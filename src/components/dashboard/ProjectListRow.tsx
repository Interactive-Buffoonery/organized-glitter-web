import React, { useCallback } from 'react';
import { cn } from '@/lib/utils';
import { useCompactLibrary } from '@/components/shared/CompactLibrary';
import { KitDetails, KitMeasurements, KitStatus } from './KitDetails';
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

  const compact = useCompactLibrary();
  const statusLabel = PROJECT_FILTER_STATUS_LABEL[project.status];

  const artistLabel = project.artist && project.artist !== '-' ? project.artist : null;
  const companyAndArtist = [project.company, artistLabel].filter(Boolean).join(' · ');
  const sizeAndShape = getSizeAndShapeLabel(project);
  const lifecycleDate = getLifecycleDate(project, sortField, compact ? 'numeric' : 'short');
  const date = lifecycleDate && (
    <span className="truncate">
      {lifecycleDate.label} {lifecycleDate.value}
    </span>
  );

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
          !compact && 'items-center gap-3.5 p-[7px] pr-[18px] text-sm',
          isRecentlyEdited
            ? 'border-accent bg-accent/10 ring-accent ring-opacity-50 ring-2'
            : 'border-border bg-card hover:border-primary/20'
        )}
      >
        <div
          className={cn(
            'bg-muted relative shrink-0',
            compact
              ? 'size-24 sm:size-28'
              : 'h-[69px] w-[92px] overflow-hidden rounded-lg [&_svg]:size-7'
          )}
        >
          <ProjectThumbnail
            imageUrl={project.imageUrl}
            title={project.title}
            skipImageLoading={skipImageLoading}
          />
        </div>

        <div
          className={cn(
            'flex min-w-0 flex-1 flex-col justify-center',
            compact ? 'gap-1 p-2 sm:p-3' : 'gap-0.5 text-[13px] leading-[18px]'
          )}
        >
          <div className={compact ? 'min-w-0 space-y-1' : 'min-w-0 space-y-0.5'}>
            <h3
              className={cn(
                'group-hover:text-link line-clamp-1 font-semibold transition-colors duration-200',
                compact ? 'text-sm leading-tight' : 'text-[15px] leading-tight'
              )}
            >
              {project.title}
            </h3>

            {companyAndArtist && (
              <p className={cn('text-muted-foreground line-clamp-1', compact && 'text-xs')}>
                {companyAndArtist}
              </p>
            )}

            {compact && date && <p className="text-muted-foreground truncate text-xs">{date}</p>}
          </div>
          {compact ? (
            <KitDetails project={project} />
          ) : (
            <div
              className={cn(
                'text-muted-foreground flex gap-0.5',
                companyAndArtist ? 'flex-wrap items-center gap-x-2' : 'flex-col items-start'
              )}
            >
              <KitMeasurements project={project} showLabel />
              {companyAndArtist && sizeAndShape !== '-' && date && (
                <span aria-hidden="true">·</span>
              )}
              {date}
            </div>
          )}
        </div>
        {!compact && <KitStatus status={project.status} />}
      </a>
    </div>
  );
};

export default React.memo(ProjectListRowComponent);
