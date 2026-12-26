import {
  createTestQueryClient,
  it,
  expect,
  renderWithProviders,
  screen,
  userEvent,
} from '@/test-utils';
import { randomizerQueryKeys } from '@/hooks/queries/useSpinHistory';
import { SpinHistory } from '../SpinHistory';

it('counts filtered spins and lets coloring users return to both modes', async () => {
  const user = userEvent.setup();
  const queryClient = createTestQueryClient();
  const userId = 'localuser000001';
  queryClient.setQueryData(
    randomizerQueryKeys.history(userId),
    ['coloring-book', 'coloring-page'].map(mode => ({
      id: mode,
      project_title: mode,
      metadata: { mode },
      spun_at: new Date().toISOString(),
    }))
  );
  queryClient.setQueryData(randomizerQueryKeys.count(userId), 2);
  renderWithProviders(
    <SpinHistory userId={userId} canUseDiamond={false} canUseColoring disableScrollArea />,
    { queryClient }
  );
  await user.click(screen.getByRole('button', { name: 'Books' }));
  expect.soft(screen.queryByText('Showing 1 spin')).not.toBeNull();
  await user.click(screen.getByRole('button', { name: 'All' }));
  expect(screen.getByText('coloring-page')).toBeTruthy();
});

it('omits the spin count when the only craft in history is disabled', () => {
  const queryClient = createTestQueryClient();
  const userId = 'localuser000001';
  queryClient.setQueryData(randomizerQueryKeys.history(userId), [
    { id: 'kit', project_title: 'Garden', metadata: { mode: 'diamond' } },
  ]);
  queryClient.setQueryData(randomizerQueryKeys.count(userId), 1);
  renderWithProviders(<SpinHistory userId={userId} canUseDiamond={false} canUseColoring />, {
    queryClient,
  });
  expect(screen.getByText('No spins yet')).toBeTruthy();
  expect(screen.queryByText(/^Showing /)).toBeNull();
});
