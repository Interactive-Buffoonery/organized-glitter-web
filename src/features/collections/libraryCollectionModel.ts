import type { CollectionMember } from './types';

export const maxCollectionSelection = 30;
export const COLLECTION_NAME_LIMIT = 80;
export const COLLECTION_DESCRIPTION_LIMIT = 2000;
export const COLLECTION_EDIT_LIMIT = 100;

export type MembershipChange = {
  parent: string;
  item: CollectionMember;
  label: string;
  present: boolean;
};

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

function isCivilDay(value: string) {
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
