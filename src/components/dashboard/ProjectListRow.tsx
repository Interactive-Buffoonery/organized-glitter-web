import React, { useCallback } from 'react';
import { cn } from '@/lib/utils';
import { KitDetails } from './KitDetails';
import { PROJECT_FILTER_STATUS_LABEL } from '@/utils/statusColors';
import type { DashboardValidSortField } from '@/features/dashboard/dashboard.constants';
import { ProjectType } from '@/types/project';
import { getLifecycleDate, getSizeAndShapeLabel } from './projectsTableUtils';
import ProjectThumbnail from './ProjectThumbnail';

interface ProjectListRowProps {
  project: ProjectType;
  sortField?: DashboardValidSortField;
  onClick?: () => void;
  onNavigate?: (projectId: string) => void;
  skipImageLoading?: boolean;
  isRecentlyEdited?: boolean;
}

const ProjectListRowComponent = ({
  project,
  sortField,
  onClick,
  onNavigate,
  skipImageLoading = false,
  isRecentlyEdited = false,
}: ProjectListRowProps) => {
  const openProject = useCallback(() => {
    if (onNavigate) {
      onNavigate(project.id);
      return;
    }

    onClick?.();
  }, [onClick, onNavigate, project.id]);

  const handleProjectClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      ) {
        return;
      }

      if (!onNavigate && !onClick) {
        return;
      }

      event.preventDefault();
      openProject();
    },
    [onClick, onNavigate, openProject]
  );

  const statusLabel = PROJECT_FILTER_STATUS_LABEL[project.status];

  const artistLabel = project.artist && project.artist !== '-' ? project.artist : null;
  const companyAndArtist = [project.company, artistLabel].filter(Boolean).join(' · ');
  const sizeAndShape = getSizeAndShapeLabel(project);
  const lifecycleDate = getLifecycleDate(project, sortField);

  const linkLabel = [
    `Open project ${project.title}`,
    statusLabel,
    companyAndArtist || null,
    sizeAndShape !== '-' ? sizeAndShape : null,
    lifecycleDate ? `${lifecycleDate.label} ${lifecycleDate.value}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div role="listitem">
      <a
        id={`library-item-kit-row-${project.id}`}
        href={`/projects/${project.id}`}
        aria-label={linkLabel}
        onClick={handleProjectClick}
        className={cn(
          'text-card-foreground focus-visible:ring-ring group flex w-full cursor-pointer overflow-hidden rounded-xl border text-left transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none',
          isRecentlyEdited
            ? 'border-accent bg-accent/10 ring-accent ring-opacity-50 ring-2'
            : 'border-border bg-card hover:border-primary/20'
        )}
      >
        <div className="bg-muted relative size-24 flex-shrink-0 sm:size-28">
          <ProjectThumbnail
            imageUrl={project.imageUrl}
            title={project.title}
            skipImageLoading={skipImageLoading}
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-2 sm:p-3">
          <div className="min-w-0 space-y-1">
            <h3 className="group-hover:text-link line-clamp-1 text-sm leading-tight font-semibold transition-colors duration-200">
              {project.title}
            </h3>

            {companyAndArtist && (
              <p className="text-muted-foreground line-clamp-1 text-xs">{companyAndArtist}</p>
            )}

            {lifecycleDate && (
              <p className="text-muted-foreground truncate text-xs">
                {lifecycleDate.label} {lifecycleDate.value}
              </p>
            )}
          </div>
          <KitDetails project={project} />
        </div>
      </a>
    </div>
  );
};

export default React.memo(ProjectListRowComponent);
