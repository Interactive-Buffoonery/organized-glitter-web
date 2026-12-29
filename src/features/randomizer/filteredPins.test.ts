import { expect, it } from 'vitest';
import { visibleNextUp } from './nextUp';

it('keeps a filtered pin in its saved position alongside current spin candidates', () => {
  const kit = { id: 'shared', targetType: 'diamond_project' } as const;
  const page = { id: 'shared', targetType: 'coloring_page' } as const;
  expect(
    visibleNextUp<typeof kit | typeof page>(
      ['coloring_page:shared', 'diamond_project:shared'],
      [kit],
      [page]
    )
  ).toStrictEqual([page, kit]);
});
