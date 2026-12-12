import { expect, it, renderWithProviders, screen } from '@/test-utils';
import { OverviewActivityList } from '../OverviewActivityList';

it.each([
  ['diamond', ['/projects/new']],
  ['coloring', ['/projects/new?craft=coloring']],
  ['all', ['/projects/new', '/projects/new?craft=coloring']],
] as const)('offers only enabled creation routes for an empty %s library', (craft, routes) => {
  renderWithProviders(
    <OverviewActivityList
      firstProjectCraft={craft}
      items={[]}
      activeCraftFilter="diamond"
      isLoading={false}
      isError={false}
      onRetry={() => {}}
    />
  );
  expect(screen.getAllByRole('link').map(link => link.getAttribute('href'))).toStrictEqual(routes);
});
