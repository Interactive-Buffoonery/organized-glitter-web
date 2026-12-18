import {
  normalizeDateOnlyValue,
  parseDateOnlyAsLocalDate,
  toUserDateString,
} from '@/utils/date/timezoneUtils';

export type PageProgress = {
  status: string;
  started_at?: string;
  completed_at?: string;
  updated: string;
  revealed_at?: string;
};
export type ColoringActivity = { date: string; kind: 'Note' | 'Progress' };

export function pageActivity(
  page: PageProgress,
  note: string | undefined,
  timezone: string
): ColoringActivity | undefined {
  const dates = [page.started_at, page.completed_at].map(normalizeDateOnlyValue);
  dates.push(toUserDateString(page.revealed_at, timezone) ?? '');
  if (!dates.some(Boolean) && page.status !== 'not_started')
    dates.push(toUserDateString(page.updated, timezone) ?? '');
  const progress = dates.sort().at(-1);
  const date = normalizeDateOnlyValue(note);
  if (date && (!progress || date >= progress)) return { date, kind: 'Note' };
  if (progress) return { date: progress, kind: 'Progress' };
}

export function activityDateLabel(value?: string) {
  const date = parseDateOnlyAsLocalDate(value ?? '');
  return date
    ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : 'No activity yet';
}

export function bookActivities(
  pages: (PageProgress & { id: string; book: string; page_number: number })[],
  notes: { page: string; date: string }[],
  timezone: string
) {
  const latest = new Map<string, string>();
  for (const note of notes) {
    if (note.date > (latest.get(note.page) ?? '')) latest.set(note.page, note.date);
  }
  const books = new Map<string, ColoringActivity & { pageNumber: number }>();
  for (const page of pages) {
    const activity = pageActivity(page, latest.get(page.id), timezone);
    if (!activity) continue;
    const previous = books.get(page.book);
    if (
      !previous ||
      activity.date > previous.date ||
      (activity.date === previous.date && activity.kind === 'Note' && previous.kind !== 'Note')
    ) {
      books.set(page.book, { ...activity, pageNumber: page.page_number });
    }
  }
  return books;
}
