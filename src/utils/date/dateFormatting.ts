import { toUserDateString } from '@/utils/date/timezoneUtils';

/**
 * Formats dates for PocketBase storage (YYYY-MM-DD format only)
 * Handles timezone conversion and prevents double timezone conversion for date-only values
 * @param value - Date value to format (string, Date, or undefined)
 * @param userTimezone - Optional user timezone for conversion
 * @returns Formatted date string or null if empty/invalid
 */
export const formatDateForStorage = (
  value: string | Date | null | undefined,
  userTimezone?: string
): string | null => {
  if (!value || value === '') {
    return null;
  }

  // For YYYY-MM-DD strings from HTML date inputs, treat as date-only values
  // This prevents the double timezone conversion bug in toUserDateString()
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value; // Return as-is for date-only values
  }

  return toUserDateString(value, userTimezone);
};
