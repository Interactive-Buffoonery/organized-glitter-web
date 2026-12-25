/**
 * Cache Validation Utilities
 *
 * Provides utilities to validate React Query cache entries and prevent
 * queries with stale or invalid record IDs that could cause 404 errors.
 */

import { QueryClient } from '@tanstack/react-query';
import { createLogger } from '@/utils/logger';

const logger = createLogger('CacheValidation');

function cleanInvalidCacheEntries(queryClient: QueryClient): number {
  let removedCount = 0;

  const queryCache = queryClient.getQueryCache();
  const queries = queryCache.getAll();

  for (const query of queries) {
    const queryKey = query.queryKey;

    // Skip if query is currently fetching (don't interrupt in-progress requests)
    if (query.state.fetchStatus === 'fetching') continue;

    // Check if query has error state that indicates stale data
    if (query.state.error) {
      const error = query.state.error;

      // Remove queries with 404 errors - they indicate stale cache
      if (error && typeof error === 'object' && 'status' in error) {
        const status = (error as { status: number }).status;

        if (status === 404) {
          logger.debug(`Removing query with 404 error: ${queryKey.join('.')}`);
          queryClient.removeQueries({ queryKey });
          removedCount++;
          continue;
        }
      }
    }
  }

  if (removedCount > 0) {
    logger.info(`Cleaned ${removedCount} invalid cache entries`);
  }

  return removedCount;
}

/**
 * Sets up automatic cache cleaning on navigation
 *
 * IMPORTANT: This function modifies global history methods as a fallback.
 *
 * This implementation uses safeguards to preserve existing behavior:
 * - Stores original method references before modification
 * - Chains calls to preserve existing functionality
 * - Uses custom events to avoid direct coupling
 * - Includes detection to prevent double-wrapping
 * - Provides proper cleanup to restore original state
 */
export function setupAutomaticCacheCleaning(queryClient: QueryClient): () => void {
  const handleNavigation = () => {
    // Use setTimeout to run after React Query has had time to invalidate queries
    setTimeout(() => {
      cleanInvalidCacheEntries(queryClient);
    }, 100);
  };

  window.addEventListener('popstate', handleNavigation);

  // Create a safer navigation monitoring system using custom events
  const navigationHandler = (event: Event) => {
    if (event.type === 'navigation') {
      handleNavigation();
    }
  };

  // Listen for custom navigation events
  window.addEventListener('navigation', navigationHandler);

  const originalPushState = history.pushState.bind(history);
  const originalReplaceState = history.replaceState.bind(history);

  const wrappedPushState = function (this: History, ...args: Parameters<History['pushState']>) {
    const result = originalPushState.apply(this, args);

    window.dispatchEvent(
      new CustomEvent('navigation', {
        detail: { type: 'pushState', args },
      })
    );

    return result;
  };

  const wrappedReplaceState = function (
    this: History,
    ...args: Parameters<History['replaceState']>
  ) {
    const result = originalReplaceState.apply(this, args);

    window.dispatchEvent(
      new CustomEvent('navigation', {
        detail: { type: 'replaceState', args },
      })
    );

    return result;
  };

  (wrappedPushState as unknown as { __isWrapped: boolean }).__isWrapped = true;
  (wrappedReplaceState as unknown as { __isWrapped: boolean }).__isWrapped = true;

  if (!(history.pushState as unknown as { __isWrapped: boolean }).__isWrapped) {
    history.pushState = wrappedPushState;
  }
  if (!(history.replaceState as unknown as { __isWrapped: boolean }).__isWrapped) {
    history.replaceState = wrappedReplaceState;
  }

  return () => {
    window.removeEventListener('popstate', handleNavigation);
    window.removeEventListener('navigation', navigationHandler);

    // Only restore if we were the ones who wrapped it
    if (history.pushState === wrappedPushState) {
      history.pushState = originalPushState;
    }
    if (history.replaceState === wrappedReplaceState) {
      history.replaceState = originalReplaceState;
    }
  };
}
