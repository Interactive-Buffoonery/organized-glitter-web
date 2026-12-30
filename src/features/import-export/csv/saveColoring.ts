import { toUserDateString } from '@/utils/date/timezoneUtils';
import { ColoringService } from '@/services/pocketbase/coloring.service';
import { BookPublishersService } from '@/services/pocketbase/bookPublishers.service';
import { BookIllustratorsService } from '@/services/pocketbase/bookIllustrators.service';
import { ColoringMediumsService } from '@/services/pocketbase/coloringMediums.service';
import { addPageTags } from '@/services/pocketbase/libraryCollections.service';
import { COLORING_BOOK_METADATA_EXPAND } from '@/utils/csv/csvExport';
import type { SessionIdentity } from '@/services/auth/sessionIdentity';
import { assertImportSession, importSessionRequest } from './importSession';
import { normalizedName, planColoringCsv, type ColoringRow } from './coloringCsv';
import { getOrCreateColoringTagIds } from '../archive/importArchive';

export async function reviewColoring(text: string, userId: string, timezone: string) {
  const books = await ColoringService.listAllBooks({
    userId,
    expand: COLORING_BOOK_METADATA_EXPAND,
  });
  return planColoringCsv(text, books, timezone);
}
export async function saveColoring(
  text: string,
  preview: ColoringRow[],
  identity: SessionIdentity,
  timezone: string,
  progress: (n: number) => void
) {
  const user = identity.accountId;
  if (!user) throw new Error('Sign in again.');
  const check = () => assertImportSession(identity);
  const request = <T>(fn: () => Promise<T>) => importSessionRequest(identity, fn);
  const fresh = await request(() => reviewColoring(text, user, timezone));
  if (JSON.stringify(fresh) !== JSON.stringify(preview))
    throw new Error('Your Library changed. Choose the CSV again to review it.');
  const rows = fresh.filter(r => !r.skip);
  const bookIds = [...new Set(rows.flatMap(r => (r.bookId ? [r.bookId] : [])))];
  const pages = bookIds.length
    ? await request(() => ColoringService.listAllPagesByBook(user, bookIds))
    : {};
  const mediums = rows.some(r => r.mediums?.length)
    ? (await request(() => ColoringMediumsService.listColoringMediums(user))).items
    : [];
  const imported: { title: string; href: string }[] = [];
  for (const row of rows) {
    const ids = row.tags.length
      ? await request(() => getOrCreateColoringTagIds(row.tags, check))
      : [];
    if (row.book) {
      const publisher = row.publisher
        ? (
            await request(() =>
              BookPublishersService.createIfNotExists({ name: row.publisher }, user)
            )
          ).id
        : undefined;
      const illustrator = row.illustrator
        ? (
            await request(() =>
              BookIllustratorsService.createIfNotExists({ name: row.illustrator }, user)
            )
          ).id
        : undefined;
      const input = { ...row.book, publisher, illustrator };
      const saved = await request(() => ColoringService.createBookWithTags(input, ids));
      if (saved.tagSyncError || saved.tagsUnconfirmed)
        throw new Error('Book saved. Check the tags on ' + row.title + '.');
      imported.push({ title: saved.book.title, href: '/coloring/' + saved.book.id });
    } else if (row.bookId && row.page) {
      const page = pages[row.bookId]?.find(p => p.pageNumber === row.number);
      if (!page) throw new Error('Page missing in ' + row.title);
      const mediumIds = new Set(page.mediumIds);
      for (const name of row.mediums ?? []) {
        const matches = mediums.filter(m => normalizedName(m.name) === normalizedName(name));
        if (matches.length > 1) throw new Error('Multiple mediums named ' + name);
        let medium = matches[0];
        if (!medium) {
          medium = await request(() =>
            ColoringMediumsService.createColoringMedium({
              name,
              type: 'other',
              colorCount: '0',
              brand: '',
              notes: '',
            })
          );
          mediums.push(medium);
        }
        mediumIds.add(medium.id);
      }
      const patch = {
        ...row.page,
        revealed_at:
          row.page.revealed_at &&
          toUserDateString(row.page.revealed_at, timezone) !==
            toUserDateString(page.revealedAt, timezone)
            ? row.page.revealed_at
            : undefined,
        // Explicitly leave an undated completion blank so the server won't assign today.
        completed_at:
          row.page.completed_at ??
          (row.page.status === 'completed' && page.status !== 'completed' && !page.completedAt
            ? ''
            : undefined),
        mediums: mediumIds.size > page.mediumIds.length ? [...mediumIds] : undefined,
      };
      if (Object.values(patch).some(v => v !== undefined))
        await request(() => ColoringService.updatePage(page.id, patch, page.updatedAt));
      if (ids.length) await request(() => addPageTags(user, [page.id], ids));
      imported.push({
        title: row.title + ', page ' + page.pageNumber,
        href: '/coloring/' + row.bookId + '/pages/' + page.id,
      });
    }
    progress(imported.length);
  }
  return imported;
}
