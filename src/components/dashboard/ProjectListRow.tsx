import React, { useCallback } from 'react';
import { cn } from '@/lib/utils';
import { useCompactLibrary } from '@/components/shared/CompactLibrary';
import { Ellipsis } from 'lucide-react';
import { LibraryContext } from '@/components/library/libraryContext';
import { KitMeasurements, KitStatus } from './KitDetails';
import { PROJECT_FILTER_STATUS_LABEL } from '@/utils/statusColors';
import type { DashboardValidSortField } from '@/features/dashboard/dashboard.constants';
import { ProjectType } from '@/types/project';
import { getLifecycleDate, getSizeAndShapeLabel, getListDate } from './projectsTableUtils';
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
  const month = compact ? 'numeric' : 'short';
  const sortDate = getListDate(project, sortField, month);
  const lifecycleDate = sortDate ?? getLifecycleDate(project, sortField, month);
  const actions = React.useContext(LibraryContext);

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
    <div role="listitem" className="relative">
      <a
        id={`library-item-kit-row-${project.id}`}
        href={`/projects/${project.id}`}
        aria-label={linkLabel}
        onClick={handleProjectClick}
        onKeyDown={event => {
          if (
            !compact &&
            actions &&
            (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))
          ) {
            event.preventDefault();
            actions.select({ kind: 'kit', data: project }, 'More', event.currentTarget);
          }
        }}
        className={cn(
          'text-card-foreground focus-visible:ring-ring group flex w-full cursor-pointer overflow-hidden rounded-xl border text-left transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none',
          compact ? 'items-center p-2' : 'items-center gap-3.5 p-[7px] pr-12 text-sm',
          isRecentlyEdited
            ? 'border-accent bg-accent/10 ring-accent ring-opacity-50 ring-2'
            : 'border-border bg-card hover:border-primary/20'
        )}
      >
        <div
          className={cn(
            'bg-muted relative shrink-0',
            compact
              ? 'size-[72px] overflow-hidden rounded-lg'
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
            compact ? 'gap-1 px-2 text-xs' : 'gap-0.5 text-[13px] leading-[18px]'
          )}
        >
          <div className={compact ? 'min-w-0 space-y-1' : 'min-w-0 space-y-0.5'}>
            <h3
              className={cn(
                'group-hover:text-link font-semibold transition-colors duration-200',
                compact
                  ? 'line-clamp-2 text-sm leading-tight'
                  : 'line-clamp-1 text-[15px] leading-tight'
              )}
            >
              {project.title}
            </h3>

            {companyAndArtist && (
              <p className={cn('text-muted-foreground line-clamp-1', compact && 'text-xs')}>
                {companyAndArtist}
              </p>
            )}

            {sortDate && (
              <p className="text-muted-foreground text-xs">
                {sortDate.label} {sortDate.value}
              </p>
            )}
          </div>
          {compact && (
            <div className="space-y-1">
              <KitMeasurements project={project} showLabel />
              <KitStatus status={project.status} />
            </div>
          )}
        </div>
        {!compact && (
          <>
            <KitMeasurements project={project} showLabel />
            <span className="w-28">
              <KitStatus status={project.status} />
            </span>
          </>
        )}
      </a>
      {!compact && actions && (
        <button
          type="button"
          className="text-link absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center rounded-full"
          aria-label={`More actions for ${project.title}`}
          onClick={event =>
            actions.select({ kind: 'kit', data: project }, 'More', event.currentTarget)
          }
        >
          <Ellipsis aria-hidden className="size-5" />
        </button>
      )}
    </div>
  );
};

export default React.memo(ProjectListRowComponent);
