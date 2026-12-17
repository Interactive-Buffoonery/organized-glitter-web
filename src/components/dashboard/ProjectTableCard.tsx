import { StatusPill } from '@/components/shared/StatusPill';
import { PROJECT_STATUS_DOT } from '@/utils/statusColors';
import React, { useCallback, useId } from 'react';
import { cn } from '@/lib/utils';
import { useProjectStatus } from '@/hooks/useProjectStatus';
import type { DashboardValidSortField } from '@/features/dashboard/dashboard.constants';
import { ProjectType } from '@/types/project';
import { getLifecycleDate } from './projectsTableUtils';
import { KitMeasurements } from './KitDetails';
import ProjectThumbnail from './ProjectThumbnail';

interface ProjectTableCardProps {
  project: ProjectType;
  sortField?: DashboardValidSortField;
  onNavigate: (projectId: string) => void;
  isRecentlyEdited?: boolean;
}

const ProjectTableCardComponent = ({
  project,
  sortField,
  onNavigate,
  isRecentlyEdited = false,
}: ProjectTableCardProps) => {
  const { getStatusLabel } = useProjectStatus();
  const detailsId = useId();

  const openProject = useCallback(() => {
    onNavigate(project.id);
  }, [onNavigate, project.id]);

  const statusLabel =
    project.status === 'purchased'
      ? 'Purchased'
      : project.status === 'kitted'
        ? 'Kitted Up'
        : getStatusLabel(project.status);

  const lifecycleDate = getLifecycleDate(project, sortField);
  const companyAndArtist = [project.company, project.artist]
    .filter(value => value && value !== '-')
    .join(' · ');

  return (
    <button
      id={`library-item-kit-table-card-${project.id}`}
      type="button"
      onClick={openProject}
      className={cn(
        'glow-hover text-card-foreground focus-visible:ring-ring group flex w-full cursor-pointer overflow-hidden rounded-xl border text-left shadow-sm transition-all duration-300 ease-out focus-visible:ring-2 focus-visible:outline-none',
        isRecentlyEdited
          ? 'border-accent bg-accent/10 ring-accent ring-opacity-50 ring-2'
          : 'border-border bg-card hover:border-primary/20'
      )}
      aria-label={`Open project ${project.title}`}
      aria-describedby={detailsId}
    >
      <div className="bg-muted relative min-h-24 w-24 flex-shrink-0">
        <div className="absolute inset-0">
          <ProjectThumbnail imageUrl={project.imageUrl} title={project.title} />
        </div>
      </div>

      <div
        id={detailsId}
        className="flex min-w-0 flex-1 flex-col items-start justify-center gap-1 p-2 sm:flex-row sm:items-center sm:gap-3 sm:p-3"
      >
        <div className="w-full min-w-0 flex-1 space-y-1">
          <h3
            className="group-hover:text-link line-clamp-2 text-sm leading-tight font-semibold wrap-anywhere transition-colors duration-200"
            title={project.title}
          >
            {project.title}
          </h3>
          {companyAndArtist && (
            <p className="text-muted-foreground line-clamp-1 text-xs">{companyAndArtist}</p>
          )}
          <div className="text-muted-foreground text-xs">
            <KitMeasurements project={project} showLabel />
          </div>
          {lifecycleDate && (
            <p className="text-muted-foreground text-xs tabular-nums">
              {lifecycleDate.label} {lifecycleDate.value}
            </p>
          )}
        </div>

        <div className="flex-shrink-0">
          <StatusPill label={statusLabel} dotClassName={PROJECT_STATUS_DOT[project.status]} />
        </div>
      </div>
    </button>
  );
};

export default React.memo(ProjectTableCardComponent);
