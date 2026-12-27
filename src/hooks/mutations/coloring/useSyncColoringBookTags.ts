import { useMutation, useQueryClient } from '@tanstack/react-query';

import { invalidateStatsQueries } from '@/hooks/mutations/statsInvalidation';
import { runPostWriteEffect } from '@/hooks/mutations/runPostWriteEffect';
import { ColoringTagService } from '@/services/pocketbase/coloringTags.service';
import { isServiceResponseError } from '@/types/shared';
import type { Tag } from '@/types/tag';
import { createLogger } from '@/utils/logger';
import { getCachedColoringBook, refreshColoringBookTags } from './coloringMutationCache';

const logger = createLogger('useSyncColoringBookTags');

interface SyncColoringBookTagsVariables {
  bookId: string;
  tags: Tag[];
  shownTags: Tag[];
}

export function useSyncColoringBookTags() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { label: 'coloring_book_tags_sync' },
    onMutate: ({ bookId }: SyncColoringBookTagsVariables) => ({
      startRevision: getCachedColoringBook(queryClient, bookId)?.revision,
    }),
    mutationFn: ({ bookId, tags, shownTags }: SyncColoringBookTagsVariables) =>
      ColoringTagService.syncBookTags(
        bookId,
        tags.map(tag => tag.id),
        shownTags.map(tag => tag.id)
      ),
    onSuccess: async (response, { bookId, tags }, { startRevision }) => {
      if (isServiceResponseError(response)) return;

      runPostWriteEffect(logger, 'Coloring Stats refresh failed after tag sync', () => {
        invalidateStatsQueries(queryClient, 'coloring');
      });
      await refreshColoringBookTags(queryClient, bookId, tags, startRevision);
    },
  });
}
