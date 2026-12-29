import { createTestQueryClient, expect, it, renderWithProviders, screen } from '@/test-utils';
import { AuthProvider } from '@/contexts/AuthContext/AuthContext';
import { useCreateSpin } from '@/hooks/mutations/useCreateSpin';
import { useUpdateSpinMetadata } from '@/hooks/mutations/useUpdateSpinMetadata';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { RandomizerTargetsService } from '@/services/pocketbase/randomizerTargets.service';
import { DEFAULT_RANDOMIZER_ELIGIBILITY } from '@/types/randomizer';
import { useRandomizerSession } from '../useRandomizerSession';

it('shows the only library kit directly without offering a spin', () => {
  const queryClient = createTestQueryClient();
  const userId = 'localuser000001';
  queryClient.setQueryData(
    queryKeys.randomizerTargets.list(userId, 'diamond', DEFAULT_RANDOMIZER_ELIGIBILITY),
    [
      {
        id: 'kit',
        mode: 'diamond',
        targetType: 'diamond_project',
        title: 'Garden',
        href: '/projects/kit',
      },
    ]
  );
  function Pick() {
    const session = useRandomizerSession({
      userId,
      canUseDiamond: true,
      canUseColoring: false,
      isLoadingVerticals: false,
      createSpin: useCreateSpin().mutateAsync,
      updateSpinMetadata: useUpdateSpinMetadata().mutateAsync,
      listColoringPageTargets: RandomizerTargetsService.listColoringPageTargets,
    });
    return session.stats.canSpin ? (
      <button type="button">Spin</button>
    ) : (
      <a href={session.lastSpinResult?.href}>{session.lastSpinResult?.title}</a>
    );
  }
  renderWithProviders(
    <AuthProvider>
      <Pick />
    </AuthProvider>,
    { queryClient }
  );
  expect(screen.getByRole('link', { name: 'Garden' })).toHaveAttribute('href', '/projects/kit');
});
