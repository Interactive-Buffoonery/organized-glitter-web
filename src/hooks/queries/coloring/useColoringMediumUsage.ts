import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';
import { ColoringMediumsService } from '@/services/pocketbase/coloringMediums.service';

/** Pages per medium. Only ranks suggestions, so it refreshes on its own schedule, not on every page save. */
export function useColoringMediumUsage(userId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.coloring.mediums.usage(userId ?? ''),
    queryFn: () => ColoringMediumsService.getMediumUsageCounts(userId),
    enabled: !!userId,
    ...queryFreshness('frequent'),
  });
}
