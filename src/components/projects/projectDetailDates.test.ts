import { describe, expect, it } from 'vitest';
import { getVisibleProjectDates, formatKitDate } from './projectDetailDates';
import type { ProjectType } from '@/types/project';
const project: ProjectType = {
  id: 'kit',
  userId: 'owner',
  title: 'Fox',
  status: 'progress',
  createdAt: '',
  updatedAt: '',
};
describe('project journal dates', () => {
  it('shows all dates when none are missing', () => {
    expect(
      getVisibleProjectDates({
        ...project,
        datePurchased: '2026-01-01',
        dateReceived: '2026-01-02',
        dateStarted: '2026-01-03',
        dateCompleted: '2026-01-04',
      })
    ).toHaveLength(4);
  });
});

it.each([
  ['2026-01-12', 'America/New_York', 'Jan 12'],
  ['2025-01-12', 'Pacific/Kiritimati', 'Jan 12, 2025'],
  ['2025-12-31T12:00:00Z', 'Pacific/Kiritimati', 'Jan 1'],
])('formats the milestone %s in %s', (value, timezone, expected) => {
  const result = formatKitDate(value, timezone, new Date('2026-01-12T12:00:00Z'));
  expect([result?.day, result?.year].filter(Boolean).join(', ')).toBe(expected);
});
