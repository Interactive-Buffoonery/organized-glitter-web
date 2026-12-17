import { expect, it } from 'vitest';
import { bookActivities, activityDateLabel } from '../coloringActivity';

it('compares page notes and progress by calendar day and ignores untouched pages', () => {
  const page = {
    id: 'first',
    book: 'one',
    page_number: 1,
    status: 'in_progress',
    started_at: '2026-10-03',
    updated: '2026-12-17',
  };
  const activities = bookActivities(
    [
      page,
      { ...page, id: 'second', page_number: 2, completed_at: '2026-12-10' },
      { ...page, id: 'third', book: 'two', completed_at: '2026-12-16' },
      { ...page, id: 'blank', book: 'three', status: 'not_started', started_at: '' },
    ],
    [
      { page: 'first', date: '2026-12-13 00:00:00.000Z' },
      { page: 'first', date: '2026-12-01' },
      { page: 'third', date: '2026-12-12' },
    ]
  );
  expect(activities.get('one')).toEqual({ date: '2026-12-13', kind: 'Note', pageNumber: 1 });
  expect(activities.get('two')?.date).toBe('2026-12-16');
  expect(activityDateLabel(activities.get('three')?.date)).toBe('No activity yet');
});
