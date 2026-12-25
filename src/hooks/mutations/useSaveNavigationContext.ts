/**
 * @fileoverview Auto-save mutation for navigation context preferences
 *
 * This hook provides automatic saving of dashboard filter state to the database
 * for use as navigation context fallback on direct URL access.
 *
 * @author serabi
 * @since 2025-07-02
 */

import { useMutation } from '@tanstack/react-query';
import { DashboardSettingsService } from '@/services/pocketbase/dashboardSettings.service';
import { createLogger } from '@/utils/logger';
export interface DashboardFilterContext {
  filters: {
    status: string;
    company: string;
    artist: string;
    drillShape: string;
    yearFinished: string;
    includeMiniKits: boolean;
    includeDestashed: boolean;
    includeArchived: boolean;
    searchTerm?: string;
    searchAllFields: boolean;
    selectedTags: string[];
  };
  sortField: string;
  sortDirection: string;
  currentPage: number;
  pageSize: number;
  preservationContext: {
    scrollPosition: number;
    timestamp: number;
  };
}

const logger = createLogger('useSaveNavigationContext');

interface SaveNavigationContextParams {
  userId: string;
  navigationContext: DashboardFilterContext;
}

const saveNavigationContext = async ({
  userId,
  navigationContext,
}: SaveNavigationContextParams): Promise<void> => {
  if (!userId) {
    throw new Error('User ID is required');
  }

  if (!navigationContext) {
    throw new Error('Navigation context is required');
  }

  logger.info(`💾 Saving navigation context for user ${userId}`);
  const startTime = performance.now();

  try {
    await DashboardSettingsService.saveNavigationContext(userId, navigationContext);

    const endTime = performance.now();
    logger.info(`✅ Navigation context save completed in ${Math.round(endTime - startTime)}ms`);
  } catch (error) {
    logger.error('Error saving navigation context:', error);
    throw error;
  }
};

export const useSaveNavigationContext = (userId: string) => {
  return useMutation({
    mutationFn: saveNavigationContext,
    mutationKey: ['saveNavigationContext', userId],

    onSuccess: (_, variables) => {
      const { userId } = variables;

      // Note: Removed unnecessary query invalidation that was causing infinite loops
      // Dashboard filters are managed in local state and don't need to be invalidated here
      logger.info(`✅ Successfully saved navigation context for user ${userId}`);
    },

    onError: (error, variables) => {
      const { userId } = variables;

      // Log error but don't throw - auto-save failures shouldn't break the UI
      logger.error(`❌ Failed to save navigation context for user ${userId}:`, error);
      logger.error('Save failure details:', {
        userId,
        errorMessage: error?.message,
        errorStatus:
          error && typeof error === 'object' && 'status' in error
            ? (error as { status: unknown }).status
            : undefined,
        timestamp: Date.now(),
      });
    },

    // Don't retry auto-save operations to avoid spamming the database
    retry: false,

    // Use a shorter timeout for auto-save operations
    meta: {
      timeout: 5000, // 5 seconds
    },
  });
};
