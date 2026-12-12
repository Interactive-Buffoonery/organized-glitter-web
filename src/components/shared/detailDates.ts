import { formatDateInUserTimezone, toUserDateString } from '@/utils/date/timezoneUtils';
import { getDateFieldSelectedDate } from '@/components/ui/date-field-utils';

export function formatDetailDate(value: string, timezone: string, today = new Date()) {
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

export function formatDetailDateText(value: string | undefined, timezone: string, today?: Date) {
  const formatted = value ? formatDetailDate(value, timezone, today) : null;
  return formatted ? [formatted.day, formatted.year].filter(Boolean).join(', ') : '';
}
