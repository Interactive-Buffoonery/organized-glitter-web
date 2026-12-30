import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { ColoringTagService } from '@/services/pocketbase/coloringTags.service';
import { isServiceResponseError } from '@/types/shared';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';

export function useColoringTagStats(tagIds: string[]) {
  const { user } = useAuth();

  return useQuery({
    queryKey: queryKeys.coloring.tags.stat(user?.id || '', tagIds),
    queryFn: async () => {
      const result = await ColoringTagService.getBulkColoringTagStats(tagIds);
      if (isServiceResponseError(result)) {
        throw result.error;
      }
      return result.data;
    },
    enabled: Boolean(user?.id) && tagIds.length > 0,
    ...queryFreshness('frequent'),
  });
}

export function useTaggedPages(tag: string) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  return useQuery({
    queryKey: [...queryKeys.coloring.tags.stat(userId, [tag]), 'pages'],
    queryFn: () => ColoringTagService.taggedPages(userId, tag),
    enabled: !!userId,
    ...queryFreshness('frequent'),
  });
}
