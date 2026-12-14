import { expect, it } from 'vitest';
import { orderHomePins, splitHomeItems } from './homePins';

it('leaves the first project in progress until explicitly pinned and never duplicates a pin', () => {
  const items = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];
  expect(splitHomeItems(items, [])).toStrictEqual({ pinned: [], remaining: items });
  expect(splitHomeItems(items, ['c', 'missing', 'a'])).toStrictEqual({
    pinned: [{ key: 'c' }, { key: 'a' }],
    remaining: [{ key: 'b' }],
  });
});

it('keeps hidden coloring pages in place when reordering only diamond paintings', () => {
  expect(orderHomePins(['a', 'page', 'b', 'c'], ['c', 'a', 'b'])).toStrictEqual([
    'c',
    'page',
    'a',
    'b',
  ]);
});
