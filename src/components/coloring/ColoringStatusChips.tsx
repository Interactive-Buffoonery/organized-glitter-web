import { useQuery } from '@tanstack/react-query';
import { useColoringFilters, useColoringFilterHelpers } from '@/contexts/ColoringFilterContext';
import { LibraryStatusFilter } from '@/components/shared/LibraryStatusFilter';
import { COLORING_BOOK_STATUS_LABEL } from '@/utils/statusColors';
import { ColoringService } from '@/services/pocketbase/coloring.service';
import {
  buildColoringBookListFilter,
  toColoringBookListCriteria,
} from '@/services/pocketbase/coloringBookQueryBuilder';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';
import type { ColoringBooksStatusOptions } from '@/types/pocketbase.types';

const baseStatuses: Array<ColoringBooksStatusOptions | 'all'> = [
  'all',
  'wishlist',
  'purchased',
  'in_stash',
  'in_progress',
  'completed',
];
export function ColoringStatusChips({ userId }: { userId: string }) {
  const { filters, isNavigationContextReady } = useColoringFilters();
  const { updateStatuses } = useColoringFilterHelpers();
  const switchFor: Partial<Record<ColoringBooksStatusOptions | 'all', boolean>> = {
    archived: filters.includeArchived,
    destashed: filters.includeDestashed,
  };
  const statuses = [
    ...baseStatuses,
    ...(['archived', 'destashed'] as const).filter(
      status => switchFor[status] || filters.selectedStatuses.includes(status)
    ),
  ];
  const filter = buildColoringBookListFilter(
    toColoringBookListCriteria({
      ...filters,
      selectedStatuses: [],
      includeArchived: true,
      includeDestashed: true,
    })
  );
  const { data: counts } = useQuery({
    queryKey: [...queryKeys.coloring.books.list({ userId, filter }), 'status-counts'],
    queryFn: () => ColoringService.getBookStatusCounts({ userId, filter }),
    enabled: !!userId && isNavigationContextReady,
    ...queryFreshness('frequent'),
  });
  const countFor = (status: ColoringBooksStatusOptions | 'all') => {
    if (!counts || switchFor[status] === false) return undefined;
    if (status !== 'all') return counts[status] ?? 0;
    return (
      Object.values(counts).reduce((sum, count) => sum + count, 0) -
      (filters.includeArchived ? 0 : (counts.archived ?? 0)) -
      (filters.includeDestashed ? 0 : (counts.destashed ?? 0))
    );
  };
  return (
    <LibraryStatusFilter
      value={filters.selectedStatuses.length ? filters.selectedStatuses : ['all']}
      options={statuses.map(status => ({
        value: status,
        label: status === 'all' ? 'All' : COLORING_BOOK_STATUS_LABEL[status],
        count: countFor(status),
      }))}
      onChange={status =>
        updateStatuses(
          status === 'all'
            ? []
            : filters.selectedStatuses.includes(status)
              ? filters.selectedStatuses.filter(selected => selected !== status)
              : [...filters.selectedStatuses, status]
        )
      }
    />
  );
}
