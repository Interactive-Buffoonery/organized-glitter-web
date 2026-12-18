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
    ],
    'UTC'
  );
  expect(activities.get('one')).toEqual({ date: '2026-12-13', kind: 'Note', pageNumber: 1 });
  expect(activities.get('two')?.date).toBe('2026-12-16');
  expect(activityDateLabel(activities.get('three')?.date)).toBe('No activity yet');
});

it('compares evening timestamps with calendar dates in the account timezone', () => {
  const page = {
    id: 'first',
    book: 'one',
    page_number: 1,
    status: 'in_progress',
    updated: '2026-12-18 02:30:00.000Z',
  };
  const activities = bookActivities(
    [
      page,
      {
        ...page,
        id: 'second',
        book: 'two',
        started_at: '2026-12-15',
        revealed_at: '2026-12-18T02:30:00.000Z',
      },
    ],
    [{ page: 'first', date: '2026-12-17 00:00:00.000Z' }],
    'America/New_York'
  );
  expect(activities.get('one')).toEqual({ date: '2026-12-17', kind: 'Note', pageNumber: 1 });
  expect(activities.get('two')?.date).toBe('2026-12-17');
});
