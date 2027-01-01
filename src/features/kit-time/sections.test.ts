import { expect, it } from 'vitest';
import { estimateFinish, sectionProgress } from './sections';

it('uses saved minutes per checked section and reserves 100% for the last mark', () => {
  expect(sectionProgress(24, 9, 360)).toStrictEqual({ percent: 38, left: 600 });
  expect(sectionProgress(1040, 1039, 12)).toStrictEqual({ percent: 99, left: 0 });
  expect(sectionProgress(1040, 1040, 12).percent).toBe(100);
  expect(sectionProgress(24, 0, 360).left).toBeNull();
  expect(sectionProgress(24, 9, 0).left).toBeNull();
});

it('projects from the inclusive log span only with three distinct, known, nonfuture days', () => {
  const days = ['2026-12-27', '2026-12-19', '2026-12-24'];
  const forecast = (dates: string[]) => estimateFinish(dates, 360, 600, '2027-01-01');
  expect(forecast(days)).toStrictEqual({
    first: '2026-12-19',
    last: '2026-12-27',
    days: 9,
    date: 'Jan 16',
  });
  expect(forecast([days[0], days[1], days[1]])).toBeNull();
  expect(forecast([...days, ''])).toBeNull();
  expect(forecast([...days, '2027-01-02'])).toBeNull();
});
