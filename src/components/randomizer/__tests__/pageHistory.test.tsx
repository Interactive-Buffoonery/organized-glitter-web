import { createTestQueryClient, it, expect, renderWithProviders, screen } from '@/test-utils';
import { randomizerQueryKeys } from '@/hooks/queries/useSpinHistory';
import { SpinHistory } from '../SpinHistory';

it('leads with the page number and shows the book once in older spins', () => {
  const queryClient = createTestQueryClient();
  const userId = 'localuser000001';
  queryClient.setQueryData(randomizerQueryKeys.history(userId), [
    {
      id: 'spin',
      project_title: 'Garden, page 2',
      metadata: {
        mode: 'coloring-page',
        target: {
          targetType: 'coloring_page',
          title: 'Garden, page 2',
          subtitle: 'Garden',
          href: '/coloring/book/pages/two',
        },
      },
      spun_at: new Date().toISOString(),
    },
  ]);
  queryClient.setQueryData(randomizerQueryKeys.count(userId), 1);
  renderWithProviders(
    <SpinHistory userId={userId} canUseDiamond={false} canUseColoring disableScrollArea />,
    { queryClient }
  );
  expect(screen.getByText('Page 2')).toBeVisible();
  expect(screen.getAllByText(/Garden/)).toHaveLength(1);
});
