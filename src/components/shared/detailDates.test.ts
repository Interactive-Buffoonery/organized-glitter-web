import { expect, it } from 'vitest';
import { formatDetailDate, formatDetailDateText } from './detailDates';

const today = new Date('2026-01-12T12:00:00Z');

it.each([
  ['2026-01-12', 'America/New_York', 'Jan 12'],
  ['2025-01-12', 'Pacific/Kiritimati', 'Jan 12, 2025'],
  ['2025-12-31T12:00:00Z', 'Pacific/Kiritimati', 'Jan 1'],
])('formats the milestone %s in %s', (value, timezone, expected) => {
  const result = formatDetailDate(value, timezone, today);
  expect([result?.day, result?.year].filter(Boolean).join(', ')).toBe(expected);
});

it.each([
  ['2026-03-02', 'Mar 2'],
  ['2024-03-02', 'Mar 2, 2024'],
  [undefined, ''],
  ['not a date', ''],
])('formats %s as display text', (value, expected) => {
  expect(formatDetailDateText(value, 'America/New_York', today)).toBe(expected);
});
