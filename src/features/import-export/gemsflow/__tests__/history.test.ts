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

it('shows imported list entries separately from kits in the same batch', () => {
  const row = { batch: 'a', created: 'today', pending: '[]' };
  expect(
    groupImports(['stock-1', 'custom-color-2', 'kit-3'].map(source => ({ ...row, source })))
  ).toEqual([{ batch: 'a', created: 'today', pending: 0, kits: 1, stock: 1, colors: 1 }]);
});
