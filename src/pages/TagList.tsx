import { notify } from '@/lib/notifications';

/**
 * Tag List page component
 * @author @serabi
 * @created 2025-01-09
 */

import { useEffect } from 'react';
import { ManageListsLayout } from '@/components/manage-lists/ManageListsLayout';
import { Button } from '@/components/ui/button';

import TagPageHeader from '@/components/tags/TagPageHeader';
import TagTable from '@/components/tags/TagTable';
import { useMetadata } from '@/contexts/MetadataContext';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { useAppReady } from '@/hooks/useAppReady';
import { useColoringTags } from '@/hooks/queries/coloring/useColoringTags';

/**
 * TagList Component
 *
 * Main page component for managing tags. Uses MetadataContext to access
 * cached tags data, preventing duplicate API calls.
 */
const TagList = () => {
  useAppReady();
  const { user } = useAuth();
  const verticals = useEnabledVerticals(user?.id);
  const showDiamond = !verticals.isLoading && verticals.diamond_painting;
  const showColoring = !verticals.isLoading && verticals.coloring_books;
  const { tags, isLoading, error } = useMetadata();
  const diamondTags = showDiamond ? tags : [];
  const {
    data: allColoringTags = [],
    isLoading: loadingColoringTags,
    isPending: pendingColoringTags,
    fetchStatus: coloringTagsFetchStatus,
    error: coloringTagsError,
    errorUpdatedAt: coloringTagsErrorUpdatedAt,
    refetch: refetchColoringTags,
  } = useColoringTags(showColoring);
  const coloringTags = showColoring ? allColoringTags : [];
  const loading = verticals.isLoading || (showDiamond && isLoading.tags);
  const hasTags = diamondTags.length > 0 || coloringTags.length > 0;
  const isRetryingFailedColoringTags = pendingColoringTags && coloringTagsErrorUpdatedAt > 0;
  const showColoringRecovery =
    showColoring && (Boolean(coloringTagsError) || isRetryingFailedColoringTags);
  const busyColoringTags = coloringTagsFetchStatus !== 'idle';
  const coloringRecoveryCopy =
    coloringTagsFetchStatus === 'paused'
      ? { message: 'Waiting for connection...', retryLabel: 'Waiting for connection' }
      : busyColoringTags
        ? { message: 'Retrying coloring tags...', retryLabel: 'Retrying coloring tags' }
        : { message: 'Could not load coloring tags.', retryLabel: 'Retry coloring tags' };

  // Handle errors from React Query - only fire toast when error state changes
  useEffect(() => {
    if (showDiamond && error.tags) {
      notify({ kind: 'error', title: 'Tags unavailable', description: 'Could not load tags' });
    }
  }, [error.tags, showDiamond]);

  return (
    <ManageListsLayout>
      <TagPageHeader showDiamond={showDiamond} showColoring={showColoring} />

      <div className="mt-6">
        {showColoringRecovery && (
          <div
            className="border-border bg-muted/30 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2"
            role="alert"
          >
            <span className="text-muted-foreground text-sm">{coloringRecoveryCopy.message}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-disabled={busyColoringTags}
              className="aria-disabled:opacity-50"
              onClick={() => {
                if (!busyColoringTags) void refetchColoringTags();
              }}
              aria-label={coloringRecoveryCopy.retryLabel}
            >
              {busyColoringTags ? 'Retrying...' : 'Retry'}
            </Button>
          </div>
        )}
        {loadingColoringTags && !showColoringRecovery && (
          <p role="status" className="text-muted-foreground mb-3 text-sm">
            Loading coloring tags...
          </p>
        )}
        {(!showColoringRecovery || hasTags || loading) && (
          <TagTable
            tags={diamondTags}
            coloringTags={coloringTags}
            loading={loading || (loadingColoringTags && !hasTags)}
          />
        )}
      </div>
    </ManageListsLayout>
  );
};

export default TagList;
