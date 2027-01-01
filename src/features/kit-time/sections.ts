import { parseDate } from '@internationalized/date';
import { formatDateOnlyForDisplay } from '@/utils/date/timezoneUtils';
import type { Project } from '@/types/project';

export type CanvasGrid = NonNullable<Project['canvasSections']>;

export function sectionProgress(total: number, done: number, minutes: number) {
  return {
    percent: done === total ? 100 : Math.min(99, Math.round((done / total) * 100)),
    left: done && minutes ? Math.round(((total - done) * minutes) / done) : null,
  };
}

export function estimateFinish(dates: string[], minutes: number, left: number, today: string) {
  if (left < 1 || !minutes || new Set(dates).size < 3 || dates.some(d => !d || d > today))
    return null;
  const sorted = [...dates].sort();
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const days = 1 + parseDate(last).compare(parseDate(first));
  const start = parseDate(today);
  const finish = start.add({ days: Math.ceil((left * days) / minutes) });
  if (finish.compare(start) <= 0) return null;
  return {
    first,
    last,
    days,
    date: formatDateOnlyForDisplay(
      finish.toString(),
      finish.year === start.year ? 'MMM d' : 'MMM d, yyyy'
    ),
  };
}
