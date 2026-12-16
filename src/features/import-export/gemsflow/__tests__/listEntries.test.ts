import { expect, it } from 'vitest';
import { newListEntries } from '../listEntries';

it('skips repeated sources and existing codes within the same catalog without adding bag counts', () => {
  const candidates = [
    { itemId: 'one', catalog: ' dmc ', code: ' ABC ' },
    { itemId: 'two', catalog: 'Custom', code: 'abc' },
    { itemId: 'three', catalog: 'custom', code: 'ABC' },
    { itemId: 'renamed', catalog: 'Custom', code: '42' },
  ];
  expect(
    newListEntries(candidates, [{ catalog: 'DMC', code: 'abc' }], new Set(['renamed']))
  ).toEqual([candidates[1]]);
  expect(
    newListEntries([{ itemId: 'color', code: ' Rose ' }], [{ code: 'ROSE' }], new Set())
  ).toEqual([]);
});
