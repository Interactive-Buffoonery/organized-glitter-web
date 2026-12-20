import { useInfiniteQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import type { VerticalToggles } from '@/services/pocketbase/dashboardSettings.service';
import { OverviewService } from '@/services/pocketbase/overview.service';
import { queryKeys } from './queryKeys';
import { queryFreshness } from './shared/queryUtils';

export function useCollectionNoteTargets(options: {
  enabled: boolean;
  collectionIds: string[] | null;
  searchTerm: string;
  verticals?: VerticalToggles;
  bookId?: string;
}) {
  const userId = useAuth().user?.id ?? '';
  const { enabled, collectionIds, searchTerm, verticals, bookId } = options;
  const ids = collectionIds ?? [];
  return useInfiniteQuery({
    queryKey: queryKeys.noteTargets.collectionTargets(userId, ids, bookId, {
      searchTerm,
      diamondEnabled: verticals?.diamond_painting,
      coloringEnabled: verticals?.coloring_books,
    }),
    queryFn: ({ pageParam, signal }) =>
      OverviewService.getCollectionNoteTargets(userId, {
        collectionIds: ids,
        searchTerm,
        verticals,
        bookId,
        page: pageParam,
        signal,
      }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length + 1 : undefined),
    enabled: enabled && !!userId && ids.length > 0,
    ...queryFreshness('interactive'),
  });
}
