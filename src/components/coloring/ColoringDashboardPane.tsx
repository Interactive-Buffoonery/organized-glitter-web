import { LibraryStatusPosition, useCompactLibrary } from '@/components/shared/CompactLibrary';
import { useCallback, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

import {
  getActiveColoringFilterCount,
  getColoringFilterPanelCount,
  useColoringFilterHelpers,
  useColoringFilters,
  setColoringPaginationParams,
} from '@/contexts/ColoringFilterContext';
import { useColoringList } from '@/hooks/coloring/useColoringList';
import { useLibraryWidth } from '@/components/shared/CompactLibrary';
import { useAppReady } from '@/hooks/useAppReady';
import LibraryPagination from '@/components/ui/LibraryPagination';
import { Button } from '@/components/ui/button';

import LibraryViewToggle from '@/components/shared/LibraryViewToggle';
import { usePostHog } from '@posthog/react';
import { AnalyticsEvent } from '@/services/analytics-events';
import ResultsSummaryBar from '@/components/shared/ResultsSummaryBar';
import { bookFilters } from '@/components/shared/libraryFilters';
import { ColoringStatusChips } from './ColoringStatusChips';
import { ColoringBookGrid } from './ColoringBookGrid';
import { ColoringControlsRow, ColoringFilterPanel } from './ColoringFilterStrip';

interface ColoringDashboardPaneProps {
  userId: string;
}

export function ColoringDashboardPane({ userId }: ColoringDashboardPaneProps) {
  const location = useLocation();
  const locationPathname = location.pathname;
  const locationSearch = location.search;
  const isMobile = useLibraryWidth() < 1024;
  const compact = useCompactLibrary();
  const context = useColoringFilters();
  const { filters, viewType } = context;
  const layout = compact?.layout ?? viewType;
  const {
    books,
    hasPublisher,
    hasFormat,
    isLoading,
    isFetching,
    isPlaceholderData,
    isSuccess,
    isError,
    refetch,
    page,
    pageSize,
    totalItems,
    totalPages,
  } = useColoringList({ userId, table: layout === 'table' });
  const posthog = usePostHog();
  const chips = bookFilters(context);
  const { clearActiveFilters, updatePage, updatePageSize, updateSort } = useColoringFilterHelpers();
  // Dismiss splash on mount; coloring list still uses in-app loading UI.
  useAppReady();

  const hasActiveFilters = useMemo(() => getActiveColoringFilterCount(filters) > 0, [filters]);
  const lastValidPage = Math.max(1, totalPages ?? 1);
  const isCorrectingPage =
    isSuccess &&
    !isFetching &&
    !isPlaceholderData &&
    totalPages !== undefined &&
    filters.currentPage > lastValidPage;
  const getPageHref = useCallback(
    (nextPage: number) => {
      const params = setColoringPaginationParams(
        new URLSearchParams(locationSearch),
        nextPage,
        filters.pageSize
      );
      const search = params.toString();
      return `${locationPathname}${search ? `?${search}` : ''}`;
    },
    [filters.pageSize, locationPathname, locationSearch]
  );

  useEffect(() => {
    if (isCorrectingPage) {
      updatePage(lastValidPage, { replace: true });
    }
  }, [isCorrectingPage, lastValidPage, updatePage]);

  return (
    <>
      <div
        className={`grid grid-cols-1 gap-8 ${
          !isMobile ? 'lg:[grid-template-columns:260px_minmax(0,1fr)]' : ''
        }`}
      >
        {!isMobile && (
          <div>
            <ColoringFilterPanel />
          </div>
        )}
        <div className="min-w-0 space-y-4">
          <div data-library-controls="">
            <ColoringControlsRow showFilterTrigger={isMobile} />
          </div>
          <LibraryStatusPosition>
            <ColoringStatusChips userId={userId} />
          </LibraryStatusPosition>
          {(!isMobile || chips.length > 0) && (
            <ResultsSummaryBar
              viewToggle={
                <LibraryViewToggle
                  activeView={viewType}
                  onViewChange={nextView => {
                    context.setViewType(nextView);
                    posthog.capture(AnalyticsEvent.COLORING_BOOKS_VIEW_TOGGLED, {
                      craft: 'coloring',
                      surface: 'coloring_books',
                      to: nextView,
                    });
                  }}
                />
              }
              item="book"
              totalItems={totalItems}
              isLoading={isLoading}
              singlePage={totalPages === 1}
              showCount={!isError || books.length > 0}
              filters={chips}
              onClearAll={clearActiveFilters}
            />
          )}
          {isError && books.length === 0 ? (
            <div
              className="border-border/60 border-y px-6 py-12 text-center"
              role="alert"
              aria-atomic="true"
            >
              <h2 className="text-card-foreground text-xl font-semibold">
                Unable to load coloring books
              </h2>
              <p className="text-muted-foreground mt-2 text-sm">Try again in a moment.</p>
              <Button
                type="button"
                variant="outline"
                className="mt-5"
                disabled={isFetching}
                onClick={() => void refetch()}
              >
                {isFetching ? <Loader2 className="animate-spin" aria-hidden /> : null}
                {isFetching ? 'Trying again' : 'Try again'}
              </Button>
            </div>
          ) : (
            <div className="space-y-6">
              {isError ? (
                <div
                  className="border-border/60 flex flex-col items-center justify-between gap-3 border-y px-4 py-4 text-center sm:flex-row sm:text-left"
                  role="alert"
                  aria-atomic="true"
                >
                  <p className="text-muted-foreground text-sm">
                    Could not refresh coloring books. Showing the last loaded results.
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isFetching}
                    onClick={() => void refetch()}
                  >
                    {isFetching ? <Loader2 className="animate-spin" aria-hidden /> : null}
                    {isFetching ? 'Trying again' : 'Try again'}
                  </Button>
                </div>
              ) : null}

              <ColoringBookGrid
                books={books}
                isLoading={isLoading || isPlaceholderData || isCorrectingPage}
                hasActiveFilters={hasActiveFilters}
                onClearFilters={
                  getColoringFilterPanelCount(filters) > 0 ? clearActiveFilters : undefined
                }
                viewType={layout}
                hasPublisher={hasPublisher}
                hasFormat={hasFormat}
                sortField={filters.sortField}
                sortDirection={filters.sortDirection}
                onSort={updateSort}
              />

              {!isCorrectingPage && totalItems !== undefined && totalItems > 0 ? (
                <LibraryPagination
                  currentPage={page}
                  totalPages={totalPages ?? 0}
                  pageSize={pageSize}
                  totalItems={totalItems}
                  onPageChange={updatePage}
                  onPageSizeChange={updatePageSize}
                  getPageHref={getPageHref}
                  itemsLabel="books"
                  disabled={isError}
                  isLoading={isFetching}
                />
              ) : null}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
