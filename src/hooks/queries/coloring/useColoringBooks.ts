import { useUserTimezone } from '@/hooks/useUserTimezone';
import { libraryBooks, loadActivity } from '@/services/pocketbase/libraryBooks';
import { mobile } from '@/preview/mobile';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ColoringService,
  type ColoringBookListOptions,
} from '@/services/pocketbase/coloring.service';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';

export function useColoringBooks(filters: ColoringBookListOptions | undefined, table = false) {
  const client = useQueryClient();
  const timezone = useUserTimezone();
  return useQuery({
    queryKey: [...queryKeys.coloring.books.list(filters ?? { userId: '' }), table, timezone],
    queryFn: async () => {
      if (!filters) throw Error('No account selected');
      if (table || filters.sort?.includes('last_activity_at'))
        return libraryBooks(filters, !!mobile, bookIds =>
          client.fetchQuery({
            queryKey: [
              ...queryKeys.coloring.books.list({ userId: filters.userId }),
              'activity',
              timezone,
              bookIds,
            ],
            queryFn: () => loadActivity(filters.userId, timezone, bookIds),
            ...queryFreshness('activity'),
          })
        );
      if (!mobile) return ColoringService.listBooks(filters);
      const load = (page: number) => ColoringService.listBooks({ ...filters, page, perPage: 100 });
      const first = await load(1);
      const items = new Map(first.items.map(item => [item.id, item]));
      for (let page = 2; page <= first.totalPages; page++) {
        for (const item of (await load(page)).items) items.set(item.id, item);
      }
      return { ...first, items: [...items.values()], totalItems: items.size, totalPages: 1 };
    },
    enabled: !!filters?.userId,
    placeholderData: mobile ? undefined : keepPreviousData,
    ...queryFreshness(
      table || filters?.sort?.includes('last_activity_at') ? 'activity' : 'frequent'
    ),
  });
}
