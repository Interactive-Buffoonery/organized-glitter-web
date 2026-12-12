import { formatDateInUserTimezone, toUserDateString } from '@/utils/date/timezoneUtils';
import type { DateFieldKey } from '@/hooks/mutations/projectCommands';
import { getDateFieldSelectedDate } from '@/components/ui/date-field-utils';

export const PROJECT_DATES: { key: DateFieldKey; label: string; addLabel: string }[] = [
  { key: 'dateStarted', label: 'Started', addLabel: 'add start date' },
  { key: 'dateCompleted', label: 'Finished', addLabel: 'add finish date' },
];

export function formatKitDate(value: string, timezone: string, today = new Date()) {
  const date = getDateFieldSelectedDate(formatDateInUserTimezone(value, timezone, 'yyyy-MM-dd'));
  if (!date) return null;
  const currentYear = Number(toUserDateString(today, timezone)?.slice(0, 4) ?? today.getFullYear());
  const day = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
  return { day, year: date.year < currentYear ? date.year : undefined };
}
