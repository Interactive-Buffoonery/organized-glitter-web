import { expect, it } from 'vitest';
import { formatKitDate } from './projectDetailDates';

it.each([
  ['2026-01-12', 'America/New_York', 'Jan 12'],
  ['2025-01-12', 'Pacific/Kiritimati', 'Jan 12, 2025'],
  ['2025-12-31T12:00:00Z', 'Pacific/Kiritimati', 'Jan 1'],
])('formats the milestone %s in %s', (value, timezone, expected) => {
  const result = formatKitDate(value, timezone, new Date('2026-01-12T12:00:00Z'));
  expect([result?.day, result?.year].filter(Boolean).join(', ')).toBe(expected);
});
