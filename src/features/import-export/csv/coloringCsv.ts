import { dateOnlyToNoonInUserTimezone } from '@/utils/date/timezoneUtils';
import Papa from 'papaparse';
import { COLORING_BOOK_MAX_PAGES } from '@/constants/coloringBookMetadata';
import { ColoringBooksStatusOptions, ColoringPagesStatusOptions } from '@/types/pocketbase.types';
import type {
  ColoringBookDTO,
  CreateColoringBookInput,
  UpdateColoringPageInput,
} from '@/services/pocketbase/coloring.service';
import { getCsvCalendarDay } from '@/utils/csv/csvImport';
import { restoreCsvFormulaTextField } from '@/utils/csv/csvFormulaSafety';

type MatchBook = Pick<
  ColoringBookDTO,
  'id' | 'title' | 'publisherName' | 'illustratorName' | 'totalPages'
>;
export interface ColoringRow {
  title: string;
  tags: string[];
  publisher: string;
  illustrator: string;
  skip?: string;
  book?: CreateColoringBookInput;
  bookId?: string;
  number?: number;
  page?: UpdateColoringPageInput;
  mediums?: string[];
}
export const normalizedName = (s = '') =>
  s.trim().normalize('NFC').replace(/\s+/g, ' ').toLowerCase();
function status<T extends string>(value: string, options: Record<string, T>) {
  if (!value) return undefined;
  const result = Object.values(options).find(v => v === normalizedName(value).replaceAll(' ', '_'));
  if (!result) throw new Error('Unknown status');
  return result;
}
function date(value: string) {
  if (!value) return undefined;
  const day = getCsvCalendarDay(value);
  if (
    !day ||
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    throw new Error('Invalid date');
  return day;
}
export function planColoringCsv(text: string, books: MatchBook[], timezone = 'UTC'): ColoringRow[] {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    transformHeader: normalizedName,
    skipEmptyLines: 'greedy',
  });
  const headers = result.meta.fields ?? [];
  const pages = headers.includes('page number');
  if (
    result.errors.length ||
    result.meta.renamedHeaders ||
    !result.data.length ||
    !headers.includes(pages ? 'book title' : 'title') ||
    (!pages && !headers.includes('total pages'))
  )
    throw new Error(
      'Use the coloring books or coloring pages template. Check the headers and columns.'
    );
  const seen = new Set<string>();
  return result.data.map((row, i) => {
    const get = (key: string) => restoreCsvFormulaTextField(row[key]?.trim() ?? '').trim();
    const names = (key: string) => [
      ...new Set(
        get(key)
          .split(';')
          .map(s => s.trim())
          .filter(Boolean)
      ),
    ];
    const title = get(pages ? 'book title' : 'title'),
      publisher = get('publisher'),
      illustrator = get('illustrator');
    const entry: ColoringRow = { title, publisher, illustrator, tags: names('tags') };
    const n = get(pages ? 'page number' : 'total pages');
    const number = Number(n);
    if (!title || !/^\d+$/.test(n) || number < 1 || !Number.isSafeInteger(number))
      throw new Error('Row ' + (i + 2) + ': Check the title and page count or number.');
    const matches = books.filter(
      b =>
        normalizedName(b.title) === normalizedName(title) &&
        (!publisher || normalizedName(b.publisherName) === normalizedName(publisher)) &&
        (!illustrator || normalizedName(b.illustratorName) === normalizedName(illustrator))
    );
    const key = pages
      ? JSON.stringify([matches[0]?.id, number])
      : JSON.stringify([title, publisher, illustrator].map(normalizedName));
    try {
      if (pages) {
        entry.number = number;
        entry.bookId = matches[0]?.id;
        if (matches.length !== 1 || matches[0].totalPages < number)
          entry.skip = matches.length > 1 ? 'Multiple books match' : 'Book or page missing';
        entry.mediums = names('mediums');
        const revealDay = date(get('revealed at'));
        entry.page = {
          status: status(get('status'), ColoringPagesStatusOptions),
          revealed_subject: get('revealed subject') || undefined,
          revealed_at: revealDay
            ? (dateOnlyToNoonInUserTimezone(revealDay, timezone) ?? undefined)
            : undefined,
          started_at: date(get('started at')),
          completed_at: date(get('completed at')),
        };
      } else {
        if (matches.length) entry.skip = 'Already in Library';
        else if (number > COLORING_BOOK_MAX_PAGES)
          entry.skip = 'More than ' + COLORING_BOOK_MAX_PAGES + ' pages';
        entry.book = {
          title,
          total_pages: number,
          status: status(get('status'), ColoringBooksStatusOptions) ?? 'in_stash',
          series: get('series'),
          theme: get('theme'),
          isbn: get('isbn'),
          date_purchased: date(get('date purchased')),
          date_started: date(get('date started')),
          date_completed: date(get('date completed')),
        };
      }
    } catch (error) {
      throw new Error(
        'Row ' + (i + 2) + ': ' + (error instanceof Error ? error.message : 'Invalid value')
      );
    }
    if (!entry.skip && seen.has(key)) entry.skip = 'Repeated row';
    if (!entry.skip) {
      seen.add(key);
      if (!pages) {
        // A later row may identify this book by title alone.
        seen.add(JSON.stringify([normalizedName(title), '', '']));
        seen.add(JSON.stringify([normalizedName(title), normalizedName(publisher), '']));
        seen.add(JSON.stringify([normalizedName(title), '', normalizedName(illustrator)]));
      }
    }
    return entry;
  });
}
