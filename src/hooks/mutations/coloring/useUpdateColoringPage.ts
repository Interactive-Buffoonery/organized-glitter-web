import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ColoringService,
  type ColoringPageDTO,
  type UpdateColoringPageInput,
} from '@/services/pocketbase/coloring.service';
import {
  beginColoringPageMutation,
  cacheUpdatedColoringPage,
  getCachedColoringPage,
  refreshSettledColoringPage,
  restoreColoringPage,
} from '@/hooks/mutations/coloring/coloringMutationCache';
import { capture } from '@/services/analytics-escape-hatch';
import { AnalyticsEvent } from '@/services/analytics-events';
import { getColoringPageAnalyticsProperties } from '@/services/coloring-analytics';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { getCurrentDateInUserTimezone } from '@/utils/date/timezoneUtils';
import { invalidateStatsQueries } from '@/hooks/mutations/statsInvalidation';
import { runPostWriteEffect } from '@/hooks/mutations/runPostWriteEffect';
import { createLogger } from '@/utils/logger';
import {
  assertColoringPageLifecycleDateRange,
  buildColoringPagePatch,
  getColoringPageCommandEffects,
  type ColoringPageCommand,
  type ColoringPageCommandEffects,
} from '@/features/coloring-progress/coloringProgressCommands';

interface Context {
  previousPage?: ColoringPageDTO;
  patch?: UpdateColoringPageInput;
  effects: ColoringPageCommandEffects;
}

const logger = createLogger('useUpdateColoringPage');

export type { ColoringPageCommand };

interface UpdateColoringPageVariables {
  expectedUpdatedAt?: string;
  pageId: string;
  command: ColoringPageCommand;
}

export type ColoringPageMutationSurface = 'coloring_page_detail' | 'coloring_book_detail';

export function useUpdateColoringPage(
  surface: ColoringPageMutationSurface = 'coloring_page_detail'
) {
  const queryClient = useQueryClient();
  const userTimezone = useUserTimezone();
  return useMutation<ColoringPageDTO, Error, UpdateColoringPageVariables, Context>({
    meta: { label: 'coloring_page_update', surface },
    mutationFn: ({ pageId, command, expectedUpdatedAt }) => {
      const currentPage = getCachedColoringPage(queryClient, pageId);
      assertColoringPageLifecycleDateRange(
        command,
        currentPage,
        getCurrentDateInUserTimezone(userTimezone)
      );
      if (command.type === 'set-main-photo') {
        return ColoringService.setMainPagePhoto(pageId, command.filename);
      }
      const patch = buildColoringPagePatch(command);
      if (command.type === 'set-status' && command.undoOf !== undefined) {
        return ColoringService.updatePage(pageId, patch, command.undoOf);
      }
      if (expectedUpdatedAt !== undefined)
        return ColoringService.updatePage(pageId, patch, expectedUpdatedAt);
      return ColoringService.updatePage(pageId, patch);
    },
    onMutate: async ({ pageId, command }) => {
      const patch = command.type === 'set-main-photo' ? undefined : buildColoringPagePatch(command);
      const effects = getColoringPageCommandEffects(command);
      const previousPage = await beginColoringPageMutation(queryClient, pageId, patch, effects);
      return { previousPage, patch, effects };
    },
    onSuccess: (data, variables, context) => {
      runPostWriteEffect(logger, 'Coloring page Stats refresh failed after update', () => {
        invalidateStatsQueries(queryClient, 'coloring');
      });
      const effects = context?.effects ?? getColoringPageCommandEffects(variables.command);
      cacheUpdatedColoringPage(queryClient, data, effects);
      if (effects.shouldTrackStatusChange && data.status !== context?.previousPage?.status) {
        capture(
          AnalyticsEvent.COLORING_PAGE_STATUS_CHANGED,
          getColoringPageAnalyticsProperties(data, context?.patch, {
            surface,
            previous_status: context?.previousPage?.status,
            status: data.status,
          })
        );
      }

      if (effects.shouldTrackPhotoDelta) {
        const previousCount = context?.previousPage?.photos.length ?? 0;
        const nextCount = data.photos.length;
        const delta = nextCount - previousCount;
        if (delta > 0) {
          capture(
            AnalyticsEvent.COLORING_PAGE_PHOTO_ADDED,
            getColoringPageAnalyticsProperties(data, undefined, {
              surface,
              photo_delta: delta,
            })
          );
        } else if (delta < 0) {
          capture(
            AnalyticsEvent.COLORING_PAGE_PHOTO_DELETED,
            getColoringPageAnalyticsProperties(data, undefined, {
              surface,
              photo_delta: delta,
            })
          );
        }
      }

      if (effects.shouldTrackMysteryReveal) {
        capture(
          AnalyticsEvent.COLORING_MYSTERY_PAGE_REVEALED,
          getColoringPageAnalyticsProperties(data, context?.patch, {
            surface,
          })
        );
      }
    },
    onError: (_error, variables, context) => {
      restoreColoringPage(queryClient, variables.pageId, context?.previousPage);
    },
    onSettled: (_data, _error, variables) => {
      const effects = getColoringPageCommandEffects(variables.command);
      refreshSettledColoringPage(queryClient, variables.pageId, effects);
    },
  });
}
