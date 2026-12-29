import { useQuery } from '@tanstack/react-query';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { DashboardSettingsService } from '@/services/pocketbase/dashboardSettings.service';

export const useRandomizerNextUp = (userId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.dashboardSettings.randomizerNextUp(userId ?? 'anonymous'),
    queryFn: () => DashboardSettingsService.getRandomizerNextUp(userId!),
    enabled: Boolean(userId),
    ...queryFreshness('activity'),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
