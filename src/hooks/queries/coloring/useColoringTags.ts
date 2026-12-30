import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { ColoringTagService } from '@/services/pocketbase/coloringTags.service';
import { isServiceResponseError } from '@/types/shared';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';

export function useColoringTags(enabled = true) {
  const { user } = useAuth();

  return useColoringTagsForUser(user?.id, enabled);
}

export function useColoringTagsForUser(userId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.coloring.tags.list(userId),
    queryFn: async () => {
      const result = await ColoringTagService.listColoringTags();
      if (isServiceResponseError(result)) {
        throw result.error;
      }
      return result.data;
    },
    enabled: enabled && Boolean(userId),
    ...queryFreshness('frequent'),
  });
}
