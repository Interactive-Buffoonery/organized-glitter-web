import { LibraryMenu } from '@/components/library/LibraryMenu';
import { LibraryRow } from '@/components/library/LibraryRow';
import { StatusPill } from '@/components/shared/StatusPill';
import { PROJECT_FILTER_STATUS_LABEL, PROJECT_STATUS_DOT } from '@/utils/statusColors';
import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { ProjectType } from '@/types/project';
import type { DashboardValidSortField } from '@/features/dashboard/dashboard.constants';
import { PROJECTS_TABLE_COLUMNS } from '@/features/dashboard/table-columns';
import type { DividerPoint } from '@/hooks/useSortDividers';
import { formatKitMeasurements } from '@/components/shared/libraryPresentation';
import { getLifecycleDate } from './projectsTableUtils';
import ProjectTableCard, { kitTableColumns } from './ProjectTableCard';
import ProjectThumbnail from './ProjectThumbnail';

const EMPTY_DIVIDERS: DividerPoint[] = [];

interface ProjectsTableProps {
  projects: ProjectType[];
  tableColumns?: import('@/types/projectFilters').ProjectQueryResult['tableColumns'];
  sortField: DashboardValidSortField;
  /** Sort that produced the rows on screen; differs from sortField while new rows load. */
  rowsSortField?: DashboardValidSortField;
  sortDirection: 'asc' | 'desc';
  onSort: (sortField: DashboardValidSortField, sortDirection: 'asc' | 'desc') => void;
  onNavigate: (projectId: string) => void;
  recentlyEditedProjectId?: string | null;
  /**
   * Sort-aware group dividers. When the user sorts by Company/Artist/Status/date,
   * divider rows are injected between groups.
   */
  dividers?: DividerPoint[];
}

const SortIndicator = ({ active, direction }: { active: boolean; direction: 'asc' | 'desc' }) => {
  if (!active) return <ArrowUpDown className="text-muted-foreground size-4" aria-hidden="true" />;
  if (direction === 'asc') return <ArrowUp className="size-4" aria-hidden="true" />;
  return <ArrowDown className="size-4" aria-hidden="true" />;
};

const ProjectsTable = ({
  projects,
  tableColumns,
  sortField,
  rowsSortField = sortField,
  sortDirection,
  onSort,
  onNavigate,
  recentlyEditedProjectId,
  dividers = EMPTY_DIVIDERS,
}: ProjectsTableProps) => {
  const dividerByIndex = React.useMemo(
    () => new Map(dividers.map(d => [d.insertBeforeIndex, d])),
    [dividers]
  );
  const showCompany = tableColumns?.company || projects.some(project => project.company?.trim());
  const showSize = tableColumns?.size || projects.some(project => project.width && project.height);
  const showShape = tableColumns?.shape || projects.some(project => project.drillShape?.trim());
  const columns = PROJECTS_TABLE_COLUMNS.filter(
    column =>
      (column.id !== 'company' || showCompany) &&
      (column.id !== 'size' || showSize) &&
      (column.id !== 'shape' || showShape)
  );
  const columnCount = columns.length;

  const renderSortableHeader = (column: (typeof PROJECTS_TABLE_COLUMNS)[number]) => {
    if (!column.sortField) {
      if (column.id === 'actions') {
        return <span className="sr-only">Actions</span>;
      }
      return <span className="text-sm font-medium">{column.label}</span>;
    }

    const isActive = sortField === column.sortField;
    const nextDirection: 'asc' | 'desc' = isActive && sortDirection === 'asc' ? 'desc' : 'asc';

    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={cn(
          '-ml-3 h-8 px-3 text-sm font-medium',
          column.headerClassName === 'text-center' && 'mx-auto'
        )}
        onClick={() => onSort(column.sortField!, nextDirection)}
      >
        <span>{column.label}</span>
        <SortIndicator active={isActive} direction={sortDirection} />
      </Button>
    );
  };

  const stickyHeadClass = 'sticky top-0 z-10 bg-card shadow-[0_1px_0_0_hsl(var(--border))]';

  return (
    <>
      <div className="bg-card divide-y overflow-hidden rounded-xl border lg:hidden [&>.library-hold]:rounded-none">
        <div
          className={cn(
            kitTableColumns,
            'bg-muted/50 pr-11 pl-[3.25rem] text-xs font-semibold max-[360px]:pl-[2.75rem]'
          )}
        >
          <button
            type="button"
            className="flex min-h-11 items-center gap-1"
            onClick={() =>
              onSort(
                'kit_name',
                sortField === 'kit_name' && sortDirection === 'asc' ? 'desc' : 'asc'
              )
            }
          >
            Kit <SortIndicator active={sortField === 'kit_name'} direction={sortDirection} />
          </button>
          <span>Size and drill</span>
          <span>Latest</span>
        </div>
        {projects.map((project, index) => {
          const divider = dividerByIndex.get(index);
          return (
            <React.Fragment key={project.id}>
              {divider && (
                <div
                  key={`divider-${divider.label}`}
                  className={cn(
                    'bg-muted/50 text-muted-foreground mt-2 rounded-md px-3 py-1.5 text-xs font-semibold tracking-wide',
                    rowsSortField !== 'status' && 'uppercase'
                  )}
                >
                  {divider.label}
                </div>
              )}
              <LibraryRow key={project.id} item={{ kind: 'kit', data: project }}>
                <ProjectTableCard
                  project={project}
                  sortField={rowsSortField}
                  onNavigate={onNavigate}
                  isRecentlyEdited={project.id === recentlyEditedProjectId}
                />
              </LibraryRow>
            </React.Fragment>
          );
        })}
      </div>

      <div className="bg-card hidden overflow-clip rounded-xl border lg:block">
        <table className="w-full table-fixed caption-bottom text-sm">
          <TableHeader>
            <TableRow>
              {columns.map(column => (
                <TableHead
                  key={column.id}
                  aria-sort={
                    column.sortField && sortField === column.sortField
                      ? sortDirection === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : undefined
                  }
                  className={cn(stickyHeadClass, column.className, column.headerClassName)}
                >
                  {renderSortableHeader(column)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>

          <TableBody>
            {projects.map((project, index) => {
              const { size, shape } = formatKitMeasurements(project);
              const statusLabel = PROJECT_FILTER_STATUS_LABEL[project.status];
              const lifecycleDate = getLifecycleDate(project, rowsSortField);
              const artistLabel = project.artist && project.artist !== '-' ? project.artist : null;
              const divider = dividerByIndex.get(index);

              return (
                <React.Fragment key={project.id}>
                  {divider && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell
                        colSpan={columnCount}
                        className="bg-muted/50 text-muted-foreground text-sm font-medium"
                      >
                        {divider.label}
                      </TableCell>
                    </TableRow>
                  )}
                  <TableRow
                    onClick={() => onNavigate(project.id)}
                    className={cn(
                      'cursor-pointer',
                      project.id === recentlyEditedProjectId &&
                        'bg-secondary/50 hover:bg-secondary/70 dark:bg-accent/10 dark:hover:bg-accent/15'
                    )}
                  >
                    <TableCell>
                      <div className="bg-muted relative size-12 overflow-hidden rounded-md">
                        <ProjectThumbnail imageUrl={project.imageUrl} title={project.title} />
                      </div>
                    </TableCell>

                    <TableCell>
                      <button
                        id={`library-item-kit-table-row-${project.id}`}
                        type="button"
                        onClick={event => {
                          event.stopPropagation();
                          onNavigate(project.id);
                        }}
                        className="focus-visible:ring-ring block w-full text-left focus-visible:ring-2 focus-visible:outline-none"
                        aria-label={`Open project ${project.title}`}
                      >
                        <div className="space-y-0.5">
                          <p
                            className="font-medium wrap-anywhere whitespace-normal"
                            title={project.title}
                          >
                            {project.title}
                          </p>
                          {artistLabel && (
                            <p className="text-muted-foreground truncate text-xs">{artistLabel}</p>
                          )}
                        </div>
                      </button>
                    </TableCell>

                    <TableCell className="text-center">
                      <StatusPill
                        label={statusLabel}
                        dotClassName={PROJECT_STATUS_DOT[project.status]}
                      />
                    </TableCell>

                    {showCompany && (
                      <TableCell className="wrap-anywhere whitespace-normal">
                        {project.company?.trim() || (
                          <span className="text-muted-foreground">
                            <span aria-hidden="true">–</span>
                            <span className="sr-only">No company</span>
                          </span>
                        )}
                      </TableCell>
                    )}
                    {showSize && (
                      <TableCell className="text-xs whitespace-normal tabular-nums">
                        {size || '–'}
                      </TableCell>
                    )}
                    {showShape && (
                      <TableCell className="text-xs wrap-anywhere whitespace-normal">
                        {shape || '–'}
                      </TableCell>
                    )}
                    <TableCell className="text-xs whitespace-normal">
                      {lifecycleDate ? (
                        <div className="space-y-0.5">
                          <div className="text-muted-foreground">{lifecycleDate.label}</div>
                          <div className="tabular-nums">{lifecycleDate.value}</div>
                        </div>
                      ) : (
                        '-'
                      )}
                    </TableCell>
                    <TableCell>
                      <LibraryMenu item={{ kind: 'kit', data: project }} />
                    </TableCell>
                  </TableRow>
                </React.Fragment>
              );
            })}
          </TableBody>
        </table>
      </div>
    </>
  );
};

export default React.memo(ProjectsTable);
