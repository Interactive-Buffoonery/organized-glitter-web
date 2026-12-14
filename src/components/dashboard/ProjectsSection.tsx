import { LibraryStatusPosition } from '@/components/shared/CompactLibrary';
import React from 'react';
import { Button } from '@/components/ui/button';
import ProjectsGrid from '@/components/dashboard/ProjectsGrid';
import DashboardStatusSegments from '@/components/dashboard/DashboardStatusSegments';
import ResultsSummaryBar from '@/components/dashboard/ResultsSummaryBar';
import { useDashboardStatusCounts } from '@/hooks/queries/useDashboardStatusCounts';
import { useAuth } from '@/hooks/useAuth';
import { useFilterHelpers, useFilters } from '@/contexts/FilterContext';
import { getDashboardFilterSummary } from '@/contexts/FilterContext/types';
import { useDashboardPerformance } from '@/hooks/useDashboardPerformance';
import { useAppReady } from '@/hooks/useAppReady';
import { ErrorHandler } from '@/services/pocketbase/base/ErrorHandler';

interface ProjectsSectionProps {
  isCorrectingPage?: boolean;
  dashboardData: {
    projects: import('@/types/project').ProjectType[];
    totalItems: number;
    totalItemsIsEstimate: boolean;
    totalPages: number;
    isLoadingProjects: boolean;
    isFetchingProjects: boolean;
    isPlaceholderProjects?: boolean;
    errorProjects: Error | null;
    refetchProjects: () => void;
  };
}

const ProjectsSectionComponent = ({ dashboardData, isCorrectingPage }: ProjectsSectionProps) => {
  const { user } = useAuth();
  const { filters } = useFilters();
  const { updateStatus, clearActiveFilters } = useFilterHelpers();
  const filterSummary = getDashboardFilterSummary(filters, true);

  const statusCounts = useDashboardStatusCounts(user?.id, filters);

  useDashboardPerformance(dashboardData.isLoadingProjects);

  // Dismiss splash on mount; projects still use in-app loading UI.
  useAppReady();

  const hasLoadError =
    dashboardData.errorProjects && !ErrorHandler.isCancelledError(dashboardData.errorProjects);
  const errorNotice = hasLoadError ? (
    <div role="alert" className="border-border space-y-3 rounded-xl border p-5">
      <p className="text-foreground font-medium">Could not load your projects</p>
      <p className="text-muted-foreground text-sm">Please try again. Your library is still here.</p>
      <Button type="button" variant="glass" onClick={() => dashboardData.refetchProjects()}>
        Try again
      </Button>
    </div>
  ) : null;

  const hasUnavailableResults = !!hasLoadError && dashboardData.projects.length === 0;

  return (
    <div className="space-y-3 lg:col-span-3 lg:space-y-6">
      {errorNotice}

      <LibraryStatusPosition>
        <DashboardStatusSegments
          activeStatus={filters.activeStatus}
          displayedCounts={statusCounts.displayedCounts}
          isLoadingCounts={statusCounts.isLoading}
          hasCountError={!!statusCounts.error}
          onStatusChange={updateStatus}
        />
      </LibraryStatusPosition>

      <ResultsSummaryBar
        totalItems={dashboardData.totalItems}
        totalItemsIsEstimate={dashboardData.totalItemsIsEstimate}
        isLoading={dashboardData.isLoadingProjects}
        showCount={!hasUnavailableResults}
        activeFilterCount={filterSummary.count}
        activeFilterLabel={filterSummary.count > 0 ? filterSummary.activeText : null}
        onClearAll={clearActiveFilters}
      />

      {!hasUnavailableResults && (
        <ProjectsGrid dashboardData={dashboardData} isCorrectingPage={isCorrectingPage} />
      )}
    </div>
  );
};

export default React.memo(ProjectsSectionComponent);
