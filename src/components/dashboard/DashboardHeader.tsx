import { useEffect, useMemo, useRef, useState } from 'react';
import { usePostHog } from '@posthog/react';
import { Link } from 'react-router-dom';
import { CollectionEntry } from '@/features/collections/CollectionControls';
import { collectionsEnabled } from '@/features/collections/flags';
import { Button } from '@/components/ui/button';
import { ArrowUpDown, PlusCircle } from 'lucide-react';
import SearchProjects from '@/components/dashboard/SearchProjects';
import SortSheet from '@/components/dashboard/SortSheet';
import DashboardFilterSheet from '@/components/dashboard/DashboardFilterSheet';
import DashboardQuickViews from '@/components/dashboard/DashboardQuickViews';
import { useFilters, useFilterHelpers } from '@/contexts/FilterContext';
import { AnalyticsEvent } from '@/services/analytics-events';
import { findSortOption } from '@/features/dashboard/sort-options';

interface DashboardHeaderProps {
  isFetchingProjects: boolean;
  totalItems: number;
  totalItemsIsEstimate?: boolean;
  isLoadingProjects: boolean;
  showPageTitle?: boolean;
  showCreateButton?: boolean;
}

const DashboardHeader = ({
  isFetchingProjects,
  totalItems,
  totalItemsIsEstimate = false,
  isLoadingProjects,
  showPageTitle = true,
  showCreateButton = true,
}: DashboardHeaderProps) => {
  const { filters, searchDraftResetVersion } = useFilters();
  const { updateSearch, updateSearchAllFields } = useFilterHelpers();
  const posthog = usePostHog();
  const previousSearchRef = useRef(filters.searchTerm);
  const [isSortSheetOpen, setIsSortSheetOpen] = useState(false);

  const isSearchPending = isFetchingProjects && filters.searchTerm.length > 0;

  const currentSortOption = useMemo(
    () => findSortOption(filters.sortField, filters.sortDirection),
    [filters.sortField, filters.sortDirection]
  );

  const hasNonSearchFilters = useMemo(
    () =>
      filters.activeStatus !== 'everything' ||
      filters.selectedCompany !== 'all' ||
      filters.selectedArtist !== 'all' ||
      filters.selectedDrillShape !== 'all' ||
      filters.selectedYearFinished !== 'all' ||
      !filters.includeMiniKits ||
      filters.includeDestashed ||
      filters.includeArchived ||
      filters.selectedTags.length > 0,
    [filters]
  );

  useEffect(() => {
    if (previousSearchRef.current === filters.searchTerm) {
      return;
    }

    previousSearchRef.current = filters.searchTerm;

    posthog.capture(AnalyticsEvent.DASHBOARD_SEARCH_PERFORMED, {
      term_length: filters.searchTerm.length,
      had_filters: hasNonSearchFilters,
    });
  }, [filters.searchTerm, hasNonSearchFilters, posthog]);

  return (
    <div data-library-controls="" className="flex flex-col gap-4">
      {showPageTitle && (
        <h1 className="font-handwritten hidden text-4xl leading-tight tracking-tight lg:block">
          Dashboard
        </h1>
      )}
      <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:gap-3">
        <div className="w-full lg:max-w-md xl:w-auto xl:min-w-[19rem] xl:flex-1">
          <SearchProjects
            searchAllFields={filters.searchAllFields}
            onScopeChange={updateSearchAllFields}
            searchTerm={filters.searchTerm}
            resetVersion={searchDraftResetVersion}
            onSearchChange={updateSearch}
            isPending={isSearchPending}
          />
        </div>
        <div
          className={
            collectionsEnabled()
              ? 'grid grid-cols-3 gap-2 lg:hidden'
              : 'grid grid-cols-2 gap-2 lg:hidden'
          }
        >
          <DashboardFilterSheet
            totalItems={totalItems}
            totalItemsIsEstimate={totalItemsIsEstimate}
            isLoadingProjects={isLoadingProjects}
          />
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0 px-2 text-sm max-[360px]:text-xs"
            onClick={() => setIsSortSheetOpen(true)}
            aria-label={`Sort & view. Current sort: ${currentSortOption.label}`}
          >
            Sort &amp; view
          </Button>
          <CollectionEntry entryId="library-item-collections-mobile" />
        </div>
        <div className="hidden lg:contents">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={() => setIsSortSheetOpen(true)}
            aria-label={`Sort projects. Current sort: ${currentSortOption.label}`}
          >
            <ArrowUpDown className="mr-2 size-4" />
            <span className="text-muted-foreground">Sort:</span>
            <span className="ml-1 font-medium">{currentSortOption.label}</span>
          </Button>
          <CollectionEntry entryId="library-item-collections-desktop" />
          <DashboardQuickViews />
          {showCreateButton && (
            <Button asChild variant="default" size="sm" className="pointer-coarse:min-h-11">
              <Link to="/projects/new">
                <PlusCircle className="mr-2 size-4" />
                Add new project
              </Link>
            </Button>
          )}
        </div>
      </div>

      <SortSheet
        open={isSortSheetOpen}
        onOpenChange={setIsSortSheetOpen}
        resultCount={totalItems}
      />
    </div>
  );
};

export default DashboardHeader;
