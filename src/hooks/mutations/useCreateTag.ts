import { notify } from '@/lib/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ColoringTagService } from '@/services/pocketbase/coloringTags.service';
import { TagService } from '@/services/pocketbase/tags.service';
import { TagFormValues } from '@/types/tag';
import { queryKeys } from '../queries/queryKeys';
import { useAuth } from '@/hooks/useAuth';

import { isServiceResponseError } from '@/types/shared';
import { getCurrentUserId, requireAuthenticatedUser } from '@/services/auth';
import { capture } from '@/services/analytics-escape-hatch';
import { AnalyticsEvent } from '@/services/analytics-events';
import { createLogger } from '@/utils/logger';
import type { Tag } from '@/types/tag';
import { runPostWriteEffect } from './runPostWriteEffect';

const logger = createLogger('useCreateTag');

type CreateTagInput = TagFormValues & { craft?: 'diamond' | 'coloring' };

async function createTag({ craft, ...data }: CreateTagInput): Promise<Tag> {
  const response =
    craft === 'coloring'
      ? await ColoringTagService.createColoringTag(data)
      : await TagService.createTag(data);

  if (isServiceResponseError(response)) {
    throw new Error(response.error?.message || 'Failed to create tag');
  }

  return response.data;
}

export function useCreateTag() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    meta: { label: 'tag_create' },
    mutationFn: (data: CreateTagInput) => {
      requireAuthenticatedUser(user);
      return createTag(data);
    },
    onSuccess: async (tag, { craft = 'diamond' }) => {
      runPostWriteEffect(logger, 'Tag creation analytics failed', () => {
        if (getCurrentUserId() === tag.userId) {
          capture(AnalyticsEvent.TAG_CREATED, { craft });
        }
      });

      const keys = craft === 'coloring' ? queryKeys.coloring.tags : queryKeys.tags;
      // A first load still in flight would be reused by the refetch and miss the new tag.
      await queryClient.cancelQueries({ queryKey: keys.lists() });
      queryClient.invalidateQueries({ queryKey: keys.lists() });
      queryClient.invalidateQueries({ queryKey: keys.stats() });

      notify({
        kind: 'success',
        title: 'Tag created',
        description: `Tag "${tag.name}" has been created`,
      });
    },
    onError: (error: unknown) => {
      logger.error('Error creating tag:', error);

      const errorMessage = error instanceof Error ? error.message : String(error);

      if (errorMessage.includes('already exists')) {
        notify({
          kind: 'error',
          title: 'Tag name already exists',
          description: errorMessage,
        });
      } else {
        notify({
          kind: 'error',
          title: 'Tag creation failed',
          description: 'Could not create tag. Please try again.',
        });
      }
    },
  });
}
