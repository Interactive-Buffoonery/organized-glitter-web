import { isPocketBaseFileUrl } from '@/hooks/usePrivateFileUrl';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { ExternalLink, History, ChevronDown } from 'lucide-react';
import { useSpinHistory } from '@/hooks/queries/useSpinHistory';
import { useSpinHistoryCount } from '@/hooks/queries/useSpinHistoryCount';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { countUnit } from '@/utils/countUnit';
import { createLogger } from '@/utils/logger';
import type {
  RandomizerMode,
  RandomizerSpinMetadata,
  RandomizerTargetType,
} from '@/types/randomizer';

const logger = createLogger('SpinHistory');

const HISTORY_MODE_FILTERS: Array<{ value: 'all' | RandomizerMode; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'diamond', label: 'Diamonds' },
  { value: 'coloring-book', label: 'Books' },
  { value: 'coloring-page', label: 'Pages' },
];

function modeFromTargetType(targetType: RandomizerTargetType | undefined): RandomizerMode {
  if (targetType === 'coloring_book') return 'coloring-book';
  if (targetType === 'coloring_page') return 'coloring-page';
  return 'diamond';
}

function getSpinMode(metadata: RandomizerSpinMetadata | null | undefined): RandomizerMode {
  if (
    metadata?.mode === 'diamond' ||
    metadata?.mode === 'coloring-book' ||
    metadata?.mode === 'coloring-page'
  ) {
    return metadata.mode;
  }

  return modeFromTargetType(metadata?.target?.targetType);
}

interface SpinHistoryProps {
  userId: string | undefined;
  canUseDiamond: boolean;
  canUseColoring: boolean;
  disableScrollArea?: boolean;
}

export const SpinHistory: React.FC<SpinHistoryProps> = ({
  userId,
  canUseDiamond,
  canUseColoring,
  disableScrollArea = false,
}) => {
  const [showAll, setShowAll] = useState(false);
  const [modeFilter, setModeFilter] = useState<'all' | RandomizerMode>('all');

  const dynamicLimit = showAll ? 50 : 8;

  const { data: history = [], isLoading } = useSpinHistory({
    userId,
    limit: dynamicLimit,
    enabled: true,
  });
  const { data: totalHistoryCount = 0 } = useSpinHistoryCount({
    userId,
    enabled: true,
  });
  const isModeVisible = (mode: RandomizerMode) => {
    if (mode === 'diamond') return canUseDiamond;
    return canUseColoring;
  };
  const activeModeFilter = modeFilter !== 'all' && !isModeVisible(modeFilter) ? 'all' : modeFilter;
  const visibleModeFilters = HISTORY_MODE_FILTERS.filter(filter => {
    if (filter.value === 'all') return canUseColoring;
    return isModeVisible(filter.value);
  });
  const visibleHistory = history.filter(spin => isModeVisible(getSpinMode(spin.metadata)));

  /** Whether there are more history items to show beyond the current 8 */
  const hasMoreHistory = !showAll && totalHistoryCount > history.length;
  const filteredHistory =
    activeModeFilter === 'all'
      ? visibleHistory
      : visibleHistory.filter(spin => getSpinMode(spin.metadata) === activeModeFilter);

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);

      if (isNaN(date.getTime())) {
        logger.error('Invalid date string', { dateString });
        return 'Unknown';
      }

      const now = new Date();
      const diffInHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60);

      if (diffInHours < 1) {
        const diffInMinutes = Math.floor(diffInHours * 60);
        return diffInMinutes <= 1 ? 'Just now' : `${diffInMinutes}m ago`;
      } else if (diffInHours < 24) {
        return `${Math.floor(diffInHours)}h ago`;
      } else if (diffInHours < 168) {
        // 7 days
        const diffInDays = Math.floor(diffInHours / 24);
        return `${diffInDays}d ago`;
      } else {
        return date.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
      }
    } catch (error) {
      logger.error('Error formatting date', { dateString, error });
      return 'Unknown';
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="border-border/60 space-y-2 border-t py-3"
              data-testid="spin-skeleton"
            >
              <div className="bg-muted h-4 w-3/4 animate-pulse rounded" />
              <div className="bg-muted/70 h-3 w-1/2 animate-pulse rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const historyList = (
    <div className="border-border/60 divide-border/60 divide-y border-y pr-4">
      {filteredHistory.map((spin, index) => {
        const metadata = spin.metadata;
        const metadataTarget = metadata?.target ?? null;
        const savedTitle = metadataTarget?.title || spin.project_title;
        const legacyPage =
          getSpinMode(metadata) === 'coloring-page'
            ? savedTitle?.match(/^(.+), page (\d+)$/i)
            : null;
        const targetTitle = legacyPage ? 'Page ' + legacyPage[2] : savedTitle;
        const targetSubtitle =
          // Older spins saved their subtitle with dots.
          metadataTarget?.subtitle?.replace(/ [·•] /g, ', ') ||
          legacyPage?.[1] ||
          [spin.project_company, spin.project_artist].filter(Boolean).join(', ');
        const targetHref =
          metadataTarget?.href || (spin.project ? `/projects/${spin.project}` : '');
        const optionCount =
          metadata?.selectedTargetIds?.length ?? (spin.selected_projects as string[])?.length ?? 0;

        return (
          <div
            key={spin.id}
            className="hover:bg-secondary/60 dark:hover:bg-accent/20 py-3 transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              {metadataTarget?.imageUrl && isPocketBaseFileUrl(metadataTarget.imageUrl) && (
                <PrivateFileImage
                  src={metadataTarget.imageUrl}
                  loading="lazy"
                  alt=""
                  className={`h-12 shrink-0 rounded-md object-cover ${metadataTarget.targetType === 'coloring_page' ? 'w-9' : 'w-12'}`}
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <p className="min-w-0 font-medium break-words">{targetTitle}</p>
                  {index === 0 && (
                    <Badge variant="secondary" className="text-xs">
                      Latest
                    </Badge>
                  )}
                </div>
                {Array.isArray(metadata?.collectionNames) &&
                  metadata.collectionNames.length > 0 && (
                    <p className="text-primary text-sm break-words">
                      {metadata.collectionNames.join(', ')}
                    </p>
                  )}
                {targetSubtitle && (
                  <p className="text-muted-foreground mb-1 truncate text-sm">{targetSubtitle}</p>
                )}
                <p className="text-muted-foreground text-sm">
                  {formatDate(spin.spun_at)}, {optionCount} {countUnit(optionCount, 'option')}
                </p>
              </div>

              {targetHref && (
                <div className="flex-shrink-0">
                  <Button type="button" variant="ghost" size="sm" asChild className="h-auto p-1">
                    <Link
                      to={targetHref}
                      aria-label={`Go to ${targetTitle}${getSpinMode(metadata) === 'coloring-page' && targetSubtitle ? ', ' + targetSubtitle : ''}`}
                    >
                      <ExternalLink className="size-4" />
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      {visibleHistory.length > 0 && visibleModeFilters.length > 1 && (
        <div role="group" className="flex flex-wrap gap-2" aria-label="Filter spin history by mode">
          {visibleModeFilters.map(filter => (
            <Button
              key={filter.value}
              type="button"
              variant={activeModeFilter === filter.value ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setModeFilter(filter.value)}
              aria-pressed={activeModeFilter === filter.value}
              className="h-8 rounded-full px-3 text-xs"
            >
              {filter.label}
            </Button>
          ))}
        </div>
      )}

      {visibleHistory.length === 0 ? (
        <div className="text-muted-foreground py-8 text-center">
          <History className="mx-auto mb-3 size-12 opacity-50" />
          <p className="mb-1 text-base">No spins yet</p>
          <p className="text-sm">Your spin history will appear here</p>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="text-muted-foreground border-border/60 border-y py-6 text-center text-sm">
          {!showAll && hasMoreHistory
            ? 'No spins for this mode in recent history. Show more to check older spins.'
            : 'No spins for this mode yet.'}
        </div>
      ) : disableScrollArea ? (
        historyList
      ) : (
        <ScrollArea className="min-h-0 flex-1">{historyList}</ScrollArea>
      )}

      {hasMoreHistory && (
        <div className="border-t pt-3 text-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowAll(true)}
            className="text-sm"
          >
            <ChevronDown className="mr-1 size-4" />
            Show more history
          </Button>
        </div>
      )}

      {/* Footer note */}
      {filteredHistory.length > 0 && (
        <p className="text-muted-foreground mt-2 text-center text-xs">
          Showing {filteredHistory.length} {countUnit(filteredHistory.length, 'spin')}
        </p>
      )}
    </div>
  );
};
