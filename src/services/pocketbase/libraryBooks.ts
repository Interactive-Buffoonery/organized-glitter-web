import { pb } from '@/lib/pocketbase';
import { Collections } from '@/types/pocketbase.types';
import { ColoringService, type ColoringBookListOptions } from './coloring.service';
import { bookActivities } from './coloringActivity';

export async function loadActivity(userId: string, timezone: string, bookIds?: string[]) {
  const scope = (relation: 'book' | 'page.book') =>
    bookIds
      ? ' && (' + bookIds.map(id => pb.filter(`${relation} = {:id}`, { id })).join(' || ') + ')'
      : '';
  const [pages, notes] = await Promise.all([
    pb.collection(Collections.ColoringPages).getFullList({
      filter: pb.filter('book.user = {:userId}', { userId }) + scope('book'),
      fields: 'id,book,page_number,status,started_at,completed_at,revealed_at,updated',
      requestKey: null,
    }),
    pb.collection(Collections.ColoringPageProgressNotes).getFullList({
      filter: pb.filter('user = {:userId}', { userId }) + scope('page.book'),
      fields: 'id,page,date',
      requestKey: null,
    }),
  ]);
  return bookActivities(pages, notes, timezone);
}

export async function libraryBooks(
  options: ColoringBookListOptions,
  unpaged: boolean,
  activityQuery: (bookIds?: string[]) => ReturnType<typeof loadActivity>
) {
  const { userId, sort, page = 1, perPage = 50, filter } = options;
  const byActivity = sort?.includes('last_activity_at');
  const result =
    byActivity || unpaged
      ? await ColoringService.listAllBooks(options).then(items => ({
          items,
          totalItems: items.length,
          totalPages: unpaged ? 1 : Math.ceil(items.length / perPage),
        }))
      : await ColoringService.listBooks(options);
  const scoped = !byActivity && !unpaged;
  const activity = result.items.length
    ? await activityQuery(scoped ? result.items.map(book => book.id).sort() : undefined)
    : undefined;
  const items = result.items.map(book => ({
    ...book,
    activity: activity?.get(book.id),
  }));
  if (byActivity) {
    const direction = sort?.startsWith('-') ? -1 : 1;
    items.sort((a, b) => {
      if (!a.activity || !b.activity) return Number(!!b.activity) - Number(!!a.activity);
      return direction * a.activity.date.localeCompare(b.activity.date) || a.id.localeCompare(b.id);
    });
  }
  let hasPublisher = items.some(book => book.publisherId || book.series?.trim());
  let hasFormat = items.some(book => book.bookFormat);
  if (result.totalItems > items.length && (!hasPublisher || !hasFormat)) {
    const base = pb.filter('user = {:userId}', { userId });
    const metadata = await pb.collection(Collections.ColoringBooks).getFullList({
      filter: filter ? `${base} && (${filter})` : base,
      fields: 'id,publisher,series,book_format',
      requestKey: null,
    });
    hasPublisher ||= metadata.some(book => book.publisher || book.series?.trim());
    hasFormat ||= metadata.some(book => book.book_format);
  }
  return {
    ...result,
    page,
    perPage,
    hasPublisher,
    hasFormat,
    items: byActivity && !unpaged ? items.slice((page - 1) * perPage, page * perPage) : items,
  };
}
