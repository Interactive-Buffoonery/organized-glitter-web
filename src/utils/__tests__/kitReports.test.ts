import { expect, it } from 'vitest';
import { purchaseRow, timeRow, summaries } from '../kitReports';

it('keeps currencies, missing prices and free kits distinct, including kits with the same title', () => {
  const kit = {
    id: 'one',
    title: 'Sky',
    company: '',
    date_purchased: '2025-12-31 00:00:00.000Z',
    currency: 'USD',
    total_paid: 0,
    total_paid_has_value: true,
  };
  const rows = [
    kit,
    { ...kit, id: 'two', total_paid_has_value: false },
    { ...kit, id: 'three', currency: 'CAD', total_paid: 19 },
    { ...kit, id: 'four', date_purchased: '', total_paid: 40 },
  ].map(purchaseRow);
  const reports = summaries(rows, 2025, 'Kits');
  expect(reports.map(r => [r.currency, r.total, r.recorded])).toEqual([
    ['USD', 0, 1],
    ['CAD', 19, 1],
  ]);
  expect(reports[0].groups.map(g => g.total)).toEqual([0, null]);
  expect(summaries(rows, 'all', 'Months')[0].total).toBe(40);
});

it('uses the local start day, omits running timers and keeps undated time in all time', () => {
  const entry = {
    id: 'one',
    project: 'sky',
    started_at: '2026-01-01 02:00:00.000Z',
    ended_at: '2026-01-01 06:00:00.000Z',
    minutes: 240,
  };
  const rows = [
    entry,
    { ...entry, id: 'two', ended_at: '' },
    { ...entry, id: 'three', started_at: '', ended_at: '', minutes: 20 },
  ].flatMap(e => timeRow(e, 'America/New_York'));
  expect(summaries(rows, 2025, 'Months')[0].total).toBe(240);
  expect(summaries(rows, 'all', 'Kits')[0].total).toBe(260);
});
