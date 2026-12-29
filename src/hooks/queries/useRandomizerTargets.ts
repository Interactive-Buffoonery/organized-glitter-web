import { mergeCraftTargets } from '@/features/randomizer/session/randomizerSession';
import { useQuery } from '@tanstack/react-query';
import { RandomizerTargetsService } from '@/services/pocketbase/randomizerTargets.service';
import type { RandomizerEligibility, RandomizerMode } from '@/types/randomizer';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';
import { queryKeys } from '@/hooks/queries/queryKeys';

interface UseRandomizerTargetsParams {
  userId: string | undefined;
  mode: RandomizerMode;
  eligibility: RandomizerEligibility;
  collectionIds?: string[] | null;
  enabled?: boolean;
}

export function useRandomizerTargets({
  userId,
  mode,
  eligibility,
  collectionIds = null,
  enabled = true,
  mixed = false,
}: UseRandomizerTargetsParams & { mixed?: boolean }) {
  const listKey = queryKeys.randomizerTargets.list(userId ?? '', mode, eligibility);
  return useQuery({
    queryKey: collectionIds === null ? listKey : [...listKey, collectionIds, mixed],
    queryFn: async ({ signal }) => {
      const load = (craft: RandomizerMode) =>
        RandomizerTargetsService.listTargets(userId!, craft, eligibility, {
          collectionIds,
          signal,
        });
      if (!mixed || !collectionIds) return load(mode);
      const [kits, pages] = await Promise.all([load('diamond'), load('coloring-page')]);
      return mergeCraftTargets(kits, pages);
    },
    enabled: Boolean(userId) && enabled && collectionIds?.length !== 0,
    ...queryFreshness('interactive'),
    ...(collectionIds === null
      ? {}
      : {
          refetchOnMount: 'always' as const,
          refetchOnWindowFocus: 'always' as const,
        }),
  });
}

export function useRandomizerHasTargets({
  userId,
  mode,
  collectionIds = null,
  enabled,
  statuses,
}: Omit<UseRandomizerTargetsParams, 'eligibility'> & { statuses?: string[] }) {
  const presenceKey = queryKeys.randomizerTargets.presence(userId ?? '', mode);
  const scopeKey = collectionIds === null ? presenceKey : [...presenceKey, collectionIds];
  return useQuery({
    queryKey: statuses ? [...scopeKey, statuses] : scopeKey,
    queryFn: ({ signal }) =>
      RandomizerTargetsService.hasTargets(userId!, mode, { collectionIds, signal, statuses }),
    enabled: Boolean(userId) && enabled && collectionIds?.length !== 0,
    /* eslint-disable no-restricted-syntax -- one-off presence check, never cached */
    staleTime: 0,
    gcTime: 0,
    /* eslint-enable no-restricted-syntax */
  });
}
