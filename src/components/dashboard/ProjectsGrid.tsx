import { LibraryRow } from '@/components/library/LibraryRow';
import { useCompactLibrary } from '@/components/shared/useCompactLibrary';
import { getDashboardFilterPanelCount } from '@/contexts/FilterContext/types';
import React from 'react';
import { usePostHog } from '@posthog/react';
import { FlowerPotIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import ProjectGridCard from '@/components/dashboard/ProjectGridCard';
import ProjectListRow from '@/components/dashboard/ProjectListRow';
import ProjectsTable from '@/components/dashboard/ProjectsTable';
import { ProjectsWithDividers } from '@/components/dashboard/ProjectsWithDividers';
import { ProjectType } from '@/types/project';
import { useFilters, useFilterHelpers } from '@/contexts/FilterContext';
import { useAuth } from '@/hooks/useAuth';
import { useSortDividers } from '@/hooks/useSortDividers';
import { useUndatedProjectCount } from '@/hooks/queries/useUndatedProjectCount';
import LibraryPagination from '@/components/ui/LibraryPagination';
import { useNavigateToProject } from '@/hooks/useNavigateToProject';
import { useRecentlyEdited } from '@/contexts/RecentlyEditedContext';
import { useDashboardEmptyState } from '@/hooks/useDashboardEmptyState';
import { AnalyticsEvent } from '@/services/analytics-events';
import { PROJECTS_TABLE_COLUMNS } from '@/features/dashboard/table-columns';
import { setDiamondDashboardParams } from '@/contexts/FilterContext/urlHydration';

interface ProjectsGridProps {
  isCorrectingPage?: boolean;
  dashboardData: {
    projects: ProjectType[];
    tableColumns?: import('@/types/projectFilters').ProjectQueryResult['tableColumns'];
    totalItems: number;
    totalPages: number;
    isLoadingProjects: boolean;
    isFetchingProjects: boolean;
    isPlaceholderProjects?: boolean;
    moreProjects?: MoreProjects;
  };
}

interface MoreProjects {
  hasMore: boolean;
  isLoading: boolean;
  isError: boolean;
  loadMore: () => void;
  retry: () => void;
}

function LoadMoreProjects({
  more: { hasMore, isLoading, isError, loadMore, retry },
  lastProjectId,
}: {
  more: MoreProjects;
  lastProjectId: string;
}) {
  const end = React.useRef<HTMLDivElement>(null);
  const canLoad = hasMore && !isLoading && !isError;

  React.useEffect(() => {
    if (!end.current || !canLoad) return;
    const observer = new IntersectionObserver(
      entries => {
        // Fast scrolling can report "out of view" and "in view" together.
        if (entries.some(entry => entry.isIntersecting)) loadMore();
      },
      { rootMargin: '0px 0px 2000px' }
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [canLoad, loadMore]);

  if (isError) {
    return (
      <div role="alert" className="border-border space-y-3 rounded-xl border p-5">
        <p className="text-foreground font-medium">Could not load your projects</p>
        <p className="text-muted-foreground text-sm">
          Please try again. Your library is still here.
        </p>
        <Button
          type="button"
          variant="glass"
          onClick={() => {
            // This button goes away, so continue from the last kit shown.
            document
              .querySelectorAll<HTMLElement>(`[id^="library-item-"][id$="-${lastProjectId}"]`)
              .forEach(item => item.focus({ preventScroll: true }));
            retry();
          }}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (!hasMore) return null;
  return (
    <div ref={end} role="status" className="text-muted-foreground min-h-11 text-center text-sm">
      {isLoading && 'Loading projects…'}
    </div>
  );
}

const DIVIDER_CLASS =
  'bg-muted/50 text-muted-foreground rounded-md px-3 py-2 text-sm font-semibold';

const ProjectsGridComponent: React.FC<ProjectsGridProps> = ({
  dashboardData,
  isCorrectingPage = false,
}) => {
  const location = useLocation();
  const navigateToProject = useNavigateToProject();
  const posthog = usePostHog();
  const { recentlyEditedProjectId } = useRecentlyEdited();
  const { filters } = useFilters();
  const { user } = useAuth();
  const { clearActiveFilters, updatePage, updatePageSize, updateSort } = useFilterHelpers();
  const emptyState = useDashboardEmptyState();

  const {
    projects,
    isLoadingProjects: loading,
    isFetchingProjects,
    isPlaceholderProjects = false,
    totalItems,
    totalPages,
    moreProjects,
  } = dashboardData;
  const compact = useCompactLibrary();
  const viewType = compact?.layout ?? filters.viewType;
  const { sortField, currentPage, pageSize, sortDirection } = filters;
  const [rowsSortField, setRowsSortField] = React.useState(sortField);
  if (!isPlaceholderProjects && rowsSortField !== sortField) setRowsSortField(sortField);
  const getPageHref = React.useCallback(
    (page: number) => {
      const params = setDiamondDashboardParams(new URLSearchParams(location.search), {
        ...filters,
        currentPage: page,
      });
      const search = params.toString();
      return `${location.pathname}${search ? `?${search}` : ''}`;
    },
    [filters, location.pathname, location.search]
  );

  const { count: undatedCount } = useUndatedProjectCount(user?.id, sortField, filters);
  const dividerConfig = useSortDividers(rowsSortField, projects, {
    totalUndatedCount: isPlaceholderProjects ? null : undatedCount,
    isPartial: moreProjects?.hasMore,
  });

  const handleProjectNavigate = React.useCallback(
    (projectId: string) => {
      const position = projects.findIndex(project => project.id === projectId);
      navigateToProject(projectId, {
        fromLibrary: true,
        analytics: {
          fromSort: sortField,
          fromStatus: filters.activeStatus,
          position: position >= 0 ? position + 1 : undefined,
        },
      });
    },
    [filters, sortField, navigateToProject, projects]
  );

  const handleTableSort = React.useCallback(
    (nextSortField: typeof sortField, nextSortDirection: 'asc' | 'desc') => {
      updateSort(nextSortField, nextSortDirection);
      posthog.capture(AnalyticsEvent.DASHBOARD_SORT_CHANGED, {
        field: nextSortField,
        direction: nextSortDirection,
        surface: 'table',
      });
    },
    [posthog, updateSort]
  );

  if (loading || isCorrectingPage) {
    if (viewType === 'table') {
      const stickyHeadClass = 'sticky top-0 z-10 bg-card shadow-[0_1px_0_0_hsl(var(--border))]';
      return (
        <>
          <div className="space-y-3 lg:hidden">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="border-border bg-card flex animate-pulse overflow-hidden rounded-xl border shadow-sm"
              >
                <div className="bg-muted size-24 flex-shrink-0" />
                <div className="flex flex-1 items-center gap-3 p-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="bg-muted h-4 w-3/4 rounded" />
                    <div className="bg-muted h-3 w-1/2 rounded" />
                    <div className="bg-muted h-3 w-2/3 rounded" />
                  </div>
                  <div className="bg-muted h-6 w-20 flex-shrink-0 rounded-full" />
                </div>
              </div>
            ))}
          </div>

          <div className="bg-card hidden overflow-clip rounded-xl border lg:block">
            <table className="w-full table-fixed caption-bottom text-sm">
              <TableHeader>
                <TableRow>
                  {PROJECTS_TABLE_COLUMNS.map(column => (
                    <TableHead
                      key={column.id}
                      className={cn(stickyHeadClass, column.className, column.headerClassName)}
                    >
                      {column.id === 'actions' ? (
                        <span className="sr-only">Actions</span>
                      ) : (
                        column.label
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from({ length: 6 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      <div className="bg-muted size-12 animate-pulse rounded-md" />
                    </TableCell>
                    <TableCell>
                      <div className="space-y-2">
                        <div className="bg-muted h-4 w-40 max-w-full animate-pulse rounded" />
                        <div className="bg-muted h-3 w-24 max-w-full animate-pulse rounded" />
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="bg-muted mx-auto h-6 w-20 animate-pulse rounded-full" />
                    </TableCell>
                    <TableCell>
                      <div className="bg-muted h-4 w-24 max-w-full animate-pulse rounded" />
                    </TableCell>
                    <TableCell>
                      <div className="bg-muted h-4 w-20 animate-pulse rounded" />
                    </TableCell>
                    <TableCell>
                      <div className="bg-muted h-4 w-16 max-w-full animate-pulse rounded" />
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="bg-muted h-3 w-16 animate-pulse rounded" />
                        <div className="bg-muted h-3 w-20 animate-pulse rounded" />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="bg-muted ml-auto size-4 animate-pulse rounded-full" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </table>
          </div>
        </>
      );
    }

    if (viewType === 'list') {
      return (
        <div className="space-y-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="border-border bg-card animate-pulse overflow-hidden rounded-xl border shadow-sm"
            >
              <div className="flex">
                <div className="bg-muted size-24" />
                <div className="flex flex-1 items-center justify-between p-4">
                  <div className="space-y-2">
                    <div className="bg-muted h-4 w-48 rounded" />
                    <div className="bg-muted h-6 w-24 rounded" />
                  </div>
                  <div className="bg-muted h-6 w-24 rounded-full" />
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div
        className="grid grid-cols-2 gap-x-2 gap-y-4 lg:grid-cols-3 lg:gap-4 xl:grid-cols-4"
        style={
          compact ? { gridTemplateColumns: `repeat(${compact.columns},minmax(0,1fr))` } : undefined
        }
      >
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="border-border bg-card animate-pulse overflow-hidden rounded-xl border shadow-sm"
          >
            <div className="bg-muted h-48 sm:h-52" />
            <div className="space-y-2 p-4">
              <div className="flex h-10 items-start">
                <div className="bg-muted h-4 w-3/4 rounded-md" />
              </div>
              <div className="flex h-6 items-center">
                <div className="bg-muted h-6 w-20 rounded-md" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <section
        aria-label="Project results"
        className="border-border bg-card rounded-xl border px-6 py-12 text-center shadow-sm sm:px-10"
      >
        <div className="bg-muted border-border mx-auto mb-6 flex size-24 items-center justify-center rounded-xl border">
          <HugeiconsIcon
            icon={FlowerPotIcon}
            size={48}
            strokeWidth={1.8}
            aria-hidden="true"
            className="text-primary"
          />
        </div>

        <h2 className="text-card-foreground text-2xl leading-tight font-semibold">
          {emptyState.title}
        </h2>
        <p className="text-muted-foreground mx-auto mt-3 max-w-md leading-relaxed">
          {emptyState.description}
        </p>

        <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
          {emptyState.isUnfiltered ? (
            <Button
              asChild
              variant="default"
              size="lg"
              className="text-base pointer-coarse:min-h-11"
            >
              <Link to="/projects/new">Add your first kit</Link>
            </Button>
          ) : getDashboardFilterPanelCount(filters) > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="text-base"
              onClick={clearActiveFilters}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      </section>
    );
  }

  const renderGridBranch = () => (
    <div className="flex flex-col gap-4">
      <ProjectsWithDividers
        projects={projects}
        dividers={dividerConfig.dividers}
        dividerClassName={cn('col-span-full', !compact && 'my-4', DIVIDER_CLASS)}
        renderProject={project => (
          <LibraryRow grid key={project.id} item={{ kind: 'kit', data: project }}>
            <ProjectGridCard
              compactColumns={compact?.columns}
              sortField={rowsSortField}
              project={project}
              onNavigate={handleProjectNavigate}
              isRecentlyEdited={project.id === recentlyEditedProjectId}
            />
          </LibraryRow>
        )}
        className="grid grid-cols-2 gap-x-2 gap-y-4 lg:grid-cols-3 lg:gap-4 xl:grid-cols-4"
        style={
          compact ? { gridTemplateColumns: `repeat(${compact.columns},minmax(0,1fr))` } : undefined
        }
        columns={compact?.columns ?? 12}
        layoutKey={`grid-${compact?.columns}-${rowsSortField}`}
      />
    </div>
  );

  const renderListBranch = () => (
    <>
      {!compact && (
        <div
          aria-hidden="true"
          className="text-muted-foreground mb-2 flex items-center gap-3.5 border border-transparent pr-12 pl-[7px] text-xs font-semibold"
        >
          <span className="w-[92px]" />
          <span className="min-w-0 flex-1">Project</span>
          <span className="grid w-64 grid-cols-2 gap-x-2">
            <span>Size</span>
            <span>Drill shape</span>
          </span>
          <span className="w-28">Status</span>
        </div>
      )}
      <div role="list" aria-label="Projects" className="flex flex-col gap-4 lg:gap-2.5">
        <ProjectsWithDividers
          projects={projects}
          dividers={dividerConfig.dividers}
          dividerClassName={cn('my-4', DIVIDER_CLASS)}
          renderProject={project => (
            <LibraryRow key={project.id} item={{ kind: 'kit', data: project }}>
              <ProjectListRow
                project={project}
                sortField={rowsSortField}
                onNavigate={handleProjectNavigate}
                isRecentlyEdited={project.id === recentlyEditedProjectId}
              />
            </LibraryRow>
          )}
          className="space-y-4 lg:space-y-2.5"
          columns={1}
          layoutKey={`list-${rowsSortField}`}
        />
      </div>
    </>
  );

  return (
    <div className="space-y-6">
      {viewType === 'table' ? (
        <ProjectsTable
          tableColumns={dashboardData.tableColumns}
          projects={projects}
          sortField={sortField}
          rowsSortField={rowsSortField}
          sortDirection={sortDirection}
          onSort={handleTableSort}
          onNavigate={handleProjectNavigate}
          recentlyEditedProjectId={recentlyEditedProjectId}
          dividers={dividerConfig.dividers}
        />
      ) : viewType === 'list' ? (
        renderListBranch()
      ) : (
        renderGridBranch()
      )}

      {moreProjects && (
        <LoadMoreProjects more={moreProjects} lastProjectId={projects[projects.length - 1].id} />
      )}

      {totalItems > 0 && (
        <LibraryPagination
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={totalItems}
          onPageChange={updatePage}
          onPageSizeChange={updatePageSize}
          getPageHref={getPageHref}
          itemsLabel="projects"
          isLoading={isFetchingProjects}
        />
      )}
    </div>
  );
};

export default React.memo(ProjectsGridComponent);
