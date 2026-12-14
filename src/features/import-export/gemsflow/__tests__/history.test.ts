import { expect, it } from 'vitest';
import { groupImports } from '../history';

it('keeps pending photos with their own import after a reload', () => {
  expect(
    groupImports([
      { batch: 'today', created: '2026-12-13 12:04:00.000Z', pending: '[]' },
      { batch: 'today', created: '2026-12-13 12:03:00.000Z', pending: '["a","b"]' },
      { batch: 'earlier', created: '2026-12-12 11:00:00.000Z', pending: '["c"]' },
    ])
  ).toEqual([
    { batch: 'today', created: '2026-12-13 12:04:00.000Z', kits: 2, pending: 2 },
    { batch: 'earlier', created: '2026-12-12 11:00:00.000Z', kits: 1, pending: 1 },
  ]);
});
