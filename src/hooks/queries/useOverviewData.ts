import { useEffect, useRef, type RefObject } from 'react';
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/hooks/useAuth';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { queryKeys } from '@/hooks/queries/queryKeys';
import {
  OverviewService,
  startOverviewLists,
  type EarlyOverviewLists,
} from '@/services/pocketbase/overview.service';
import type { VerticalToggles } from '@/services/pocketbase/dashboardSettings.service';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';

interface UseOverviewDataOptions {
  verticals: VerticalToggles;
  verticalsLoading: boolean;
}

type EarlyRef = RefObject<EarlyOverviewLists | undefined>;

const takeEarly = (early: EarlyRef) => {
  const lists = early.current;
  early.current = undefined;
  return lists;
};

const dropEarly = (early: EarlyRef) => {
  const lists = takeEarly(early);
  lists?.diamond.abort();
  lists?.coloring.abort();
};

export function useOverviewData({ verticals, verticalsLoading }: UseOverviewDataOptions) {
  const { user } = useAuth();
  const userId = user?.id;
  const timezone = useUserTimezone();
  const early = useRef<EarlyOverviewLists | undefined>(undefined);

  // Start both crafts' lists while the craft settings load. Only the query below
  // publishes them, once it knows which crafts to show.
  useEffect(() => {
    if (userId && verticalsLoading) early.current ??= startOverviewLists(userId, timezone);
  }, [userId, timezone, verticalsLoading]);

  useEffect(() => () => dropEarly(early), [userId, timezone]);

  const query = useQuery({
    queryKey: [
      ...queryKeys.stats.overview(userId || 'anonymous'),
      verticals.diamond_painting,
      verticals.coloring_books,
      timezone,
    ],
    queryFn: () => OverviewService.getOverviewData(userId!, verticals, timezone, takeEarly(early)),
    enabled: !verticalsLoading && !!userId,
    ...queryFreshness('interactive'),
    refetchOnWindowFocus: 'always',
  });

  // The query takes the early lists as it starts. If it had no need to start, drop them.
  useEffect(() => {
    if (!verticalsLoading) dropEarly(early);
  }, [verticalsLoading]);

  return query;
}
