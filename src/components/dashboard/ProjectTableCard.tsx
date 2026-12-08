import { StatusPill } from '@/components/shared/StatusPill';
import { PROJECT_STATUS_DOT } from '@/utils/statusColors';
import React, { useCallback, useId } from 'react';
import { cn } from '@/lib/utils';
import { useProjectStatus } from '@/hooks/useProjectStatus';
import type { DashboardValidSortField } from '@/features/dashboard/dashboard.constants';
import { ProjectType } from '@/types/project';
import { getLifecycleDate, getSizeAndShapeLabel } from './projectsTableUtils';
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
  const lifecycleDateId = useId();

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
  const sizeAndShape = getSizeAndShapeLabel(project);
  const artistLabel = project.artist && project.artist !== '-' ? project.artist : null;
  const companyAndArtist = [project.company, artistLabel].filter(Boolean).join(' · ') || '-';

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
      aria-describedby={lifecycleDate ? lifecycleDateId : undefined}
    >
      <div className="bg-muted relative size-24 flex-shrink-0">
        <ProjectThumbnail imageUrl={project.imageUrl} title={project.title} />
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-3 p-3">
        <div className="min-w-0 flex-1 space-y-1">
          <h3
            className="group-hover:text-link line-clamp-2 text-sm leading-tight font-semibold wrap-anywhere transition-colors duration-200"
            title={project.title}
          >
            {project.title}
          </h3>
          <p className="text-muted-foreground line-clamp-1 text-xs">{companyAndArtist}</p>
          <p className="text-muted-foreground line-clamp-1 text-xs">
            <span className="tabular-nums">{sizeAndShape}</span>
            {lifecycleDate && (
              <>
                <span className="mx-1.5">·</span>
                <span id={lifecycleDateId}>
                  {lifecycleDate.label} <span className="tabular-nums">{lifecycleDate.value}</span>
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex-shrink-0">
          <StatusPill label={statusLabel} dotClassName={PROJECT_STATUS_DOT[project.status]} />
        </div>
      </div>
    </button>
  );
};

export default React.memo(ProjectTableCardComponent);
