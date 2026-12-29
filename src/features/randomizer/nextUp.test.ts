import { expect, it } from 'vitest';
import { toggleLegacyNextUp, toggleNextUp, visibleNextUp } from './nextUp';

const kit = { targetType: 'diamond_project', id: 'shared' } as const;
const page = { targetType: 'coloring_page', id: 'shared' } as const;
const keys = ['coloring_page:shared', 'coloring_book:hidden', 'diamond_project:shared'];

it('shows overlapping collection picks once in saved order across crafts', () => {
  expect(visibleNextUp(keys, [kit, page, kit])).toStrictEqual([page, kit]);
});

it('pins at the top and unpins the same item from another scope', () => {
  const pinned = toggleNextUp(keys.slice(1), page);
  expect(pinned).toStrictEqual(keys);
  expect(toggleNextUp(pinned, { ...page })).toStrictEqual([
    'coloring_book:hidden',
    'diamond_project:shared',
  ]);
});

it('replaces only the matching craft on a legacy server', () => {
  const original = {
    ...kit,
    mode: 'diamond',
    savedAt: '2026-01-01',
    title: 'Kit',
    subtitle: '',
    href: '/projects/shared',
  } as const;
  const savedPage = {
    ...original,
    ...page,
    mode: 'coloring-page',
    title: 'Page',
    href: '/coloring/book/pages/shared',
  } as const;
  const next = toggleLegacyNextUp(
    { version: 1, targets: { diamond: original, 'coloring-page': savedPage } },
    { ...original, id: 'other', title: 'Other', href: '/projects/other' }
  );
  expect(next.targets.diamond?.id).toBe('other');
  expect(next.targets['coloring-page']).toStrictEqual(savedPage);
});
