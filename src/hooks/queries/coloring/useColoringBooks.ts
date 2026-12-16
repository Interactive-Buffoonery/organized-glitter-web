import { mobile } from '@/preview/mobile';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ColoringService,
  type ColoringBookListOptions,
} from '@/services/pocketbase/coloring.service';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';

export function useColoringBooks(filters: ColoringBookListOptions | undefined) {
  return useQuery({
    queryKey: queryKeys.coloring.books.list(filters ?? { userId: '' }),
    queryFn: async () => {
      if (!mobile) return ColoringService.listBooks(filters!);
      if (!filters) throw Error('No account selected');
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
    ...queryFreshness('frequent'),
  });
}
