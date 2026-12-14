import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/hooks/useAuth';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { OverviewService } from '@/services/pocketbase/overview.service';
import type { VerticalToggles } from '@/services/pocketbase/dashboardSettings.service';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';

interface UseOverviewDataOptions {
  verticals?: VerticalToggles;
  enabled?: boolean;
}

export function useOverviewData(options: UseOverviewDataOptions = {}) {
  const { user } = useAuth();
  const userId = user?.id;
  const timezone = useUserTimezone();
  const { verticals, enabled = true } = options;

  return useQuery({
    queryKey: [
      ...queryKeys.stats.overview(userId || 'anonymous'),
      verticals?.diamond_painting ?? 'default',
      verticals?.coloring_books ?? 'default',
      timezone,
    ],
    queryFn: () => OverviewService.getOverviewData(userId!, verticals, timezone),
    enabled: enabled && !!userId,
    ...queryFreshness('interactive'),
    refetchOnWindowFocus: 'always',
  });
}
