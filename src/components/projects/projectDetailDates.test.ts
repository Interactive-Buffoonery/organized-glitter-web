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

it('formats a compact saved date without losing its calendar day', () => {
  expect(formatKitDate('2026-01-12', 'America/New_York')).toBe('Jan 12');
  expect(formatKitDate('2026-01-12', 'Pacific/Kiritimati')).toBe('Jan 12');
});
