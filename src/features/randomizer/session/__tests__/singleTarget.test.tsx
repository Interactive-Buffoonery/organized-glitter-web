import { createTestQueryClient, expect, it, renderHookWithProviders } from '@/test-utils';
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
  const { result } = renderHookWithProviders(
    () =>
      useRandomizerSession({
        userId,
        canUseDiamond: true,
        canUseColoring: false,
        isLoadingVerticals: false,
        createSpin: useCreateSpin().mutateAsync,
        updateSpinMetadata: useUpdateSpinMetadata().mutateAsync,
        listColoringPageTargets: RandomizerTargetsService.listColoringPageTargets,
      }),
    { queryClient }
  );
  expect(result.current.lastSpinResult?.href).toBe('/projects/kit');
  expect(result.current.stats.canSpin).toBe(false);
});
