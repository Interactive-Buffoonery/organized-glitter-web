import { dateOnlyToNoonInUserTimezone, toUserDateString } from '@/utils/date/timezoneUtils';
import type { TimeEntriesResponse } from '@/types/pocketbase.types';

type Timestamps = Pick<TimeEntriesResponse, 'started_at' | 'ended_at'>;

export function sessionDate(entry: Timestamps, zone: string) {
  return toUserDateString(entry.started_at || entry.ended_at, zone) ?? '';
}

export function sessionFields(
  date: string,
  hours: string,
  remainder: string,
  zone: string,
  previous?: Timestamps
) {
  if (!/^\d*$/.test(hours) || !/^\d*$/.test(remainder) || Number(remainder) >= 60) return null;
  const minutes = Number(hours) * 60 + Number(remainder);
  if (!Number.isSafeInteger(minutes) || minutes < 1) return null;
  if (previous && date === sessionDate(previous, zone)) return { minutes };
  // A manual entry has a day but no recorded start. A start without an end is a running timer.
  const end = date ? dateOnlyToNoonInUserTimezone(date, zone) : '';
  if (end === null) return null;
  return { minutes, started_at: '', ended_at: end };
}

export function durationText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return hours ? hours + ' h ' + String(minutes % 60).padStart(2, '0') + ' m' : minutes + ' m';
}
