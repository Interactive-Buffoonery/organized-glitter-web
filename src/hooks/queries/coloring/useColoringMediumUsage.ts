import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';
import { ColoringMediumsService } from '@/services/pocketbase/coloringMediums.service';

/** Pages per medium. Lives under the pages key so every page change refreshes it. */
export function useColoringMediumUsage(userId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.coloring.pages.mediumUsage(userId ?? ''),
    queryFn: () => ColoringMediumsService.getMediumUsageCounts(userId),
    enabled: !!userId,
    ...queryFreshness('frequent'),
  });
}
