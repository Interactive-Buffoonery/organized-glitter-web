import { LibraryStatusPosition } from '@/components/shared/CompactLibrary';
import React from 'react';
import { Button } from '@/components/ui/button';
import ProjectsGrid from '@/components/dashboard/ProjectsGrid';
import DashboardStatusSegments from '@/components/dashboard/DashboardStatusSegments';
import LibraryViewToggle from '@/components/shared/LibraryViewToggle';
import { usePostHog } from '@posthog/react';
import { AnalyticsEvent } from '@/services/analytics-events';
import ResultsSummaryBar from '@/components/shared/ResultsSummaryBar';
import { useDashboardStatusCounts } from '@/hooks/queries/useDashboardStatusCounts';
import { useAuth } from '@/hooks/useAuth';
import { useFilterHelpers, useFilters } from '@/contexts/FilterContext';
import { projectFilters } from '@/components/shared/libraryFilters';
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
  const posthog = usePostHog();
  const context = useFilters();
  const { filters } = context;
  const { updateStatus, clearActiveFilters, updateViewType } = useFilterHelpers();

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
        viewToggle={
          <LibraryViewToggle
            activeView={filters.viewType}
            onViewChange={nextView => {
              updateViewType(nextView);
              posthog.capture(AnalyticsEvent.DASHBOARD_VIEW_TOGGLED, { to: nextView });
            }}
          />
        }
        totalItems={dashboardData.totalItems}
        totalItemsIsEstimate={dashboardData.totalItemsIsEstimate}
        isLoading={dashboardData.isLoadingProjects}
        singlePage={dashboardData.totalPages === 1 && !statusCounts.error}
        showCount={!hasUnavailableResults}
        filters={projectFilters(context)}
        onClearAll={clearActiveFilters}
      />

      {!hasUnavailableResults && (
        <ProjectsGrid dashboardData={dashboardData} isCorrectingPage={isCorrectingPage} />
      )}
    </div>
  );
};

export default React.memo(ProjectsSectionComponent);
