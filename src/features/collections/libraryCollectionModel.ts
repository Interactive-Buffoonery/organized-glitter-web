import { formatDateOnlyForDisplay } from '@/utils/date/timezoneUtils';
import type { CollectionMember, CraftCollection } from './types';

export const maxCollectionSelection = 30;
export const COLLECTION_NAME_LIMIT = 80;
export const COLLECTION_DESCRIPTION_LIMIT = 2000;
export const COLLECTION_EDIT_LIMIT = 100;

export type MembershipChange = {
  parent: string;
  item: CollectionMember & { bookId?: string };
  label: string;
  present: boolean;
};

export function collectionCovers<T extends { image?: string }>(
  projects: (T | undefined)[],
  pages: (T | undefined)[]
) {
  const hasImage = (item: T | undefined): item is T => Boolean(item?.image);
  const artwork = pages.filter(hasImage);
  return [...projects.filter(hasImage).slice(0, artwork.length ? 3 : 4), ...artwork].slice(0, 4);
}

export function memberKey(item: CollectionMember) {
  return `${item.kind}:${item.id}`;
}

export function updateMembershipDraft(
  changes: MembershipChange[],
  change: MembershipChange,
  wasPresent: boolean
): MembershipChange[] {
  const otherChanges = changes.filter(
    entry => entry.parent !== change.parent || memberKey(entry.item) !== memberKey(change.item)
  );
  return change.present === wasPresent ? otherChanges : [...otherChanges, change];
}

export function craftCounts(projectCount: number, pageCount: number, separator = ' and ') {
  return (
    [
      projectCount && `${projectCount} ${projectCount === 1 ? 'kit' : 'kits'}`,
      pageCount && `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`,
    ]
      .filter(Boolean)
      .join(separator) || '0 items'
  );
}

export function collectionDateRange({
  start_day,
  end_day,
}: Pick<CraftCollection, 'start_day' | 'end_day'>) {
  if (!start_day) return '';
  const start = formatDateOnlyForDisplay(start_day, 'MMM d, yyyy') || start_day;
  if (start_day === end_day) return start;
  const sameYear = start_day.slice(0, 4) === end_day.slice(0, 4);
  const sameMonth = start_day.slice(0, 7) === end_day.slice(0, 7);
  const first = sameYear ? formatDateOnlyForDisplay(start_day, 'MMM d') : start;
  const last = formatDateOnlyForDisplay(end_day, sameMonth ? 'd, yyyy' : 'MMM d, yyyy');
  return `${first || start}–${last || end_day}`;
}

export function isCivilDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

export function validateCollectionDates(start: string, end: string) {
  if (!start && !end) return null;
  if (!start || !end) return 'Enter both dates or leave both blank.';
  if (!isCivilDay(start) || !isCivilDay(end)) return 'Enter valid dates in YYYY-MM-DD format.';
  if (end < start) return 'End date must be on or after the start date.';
  return null;
}
