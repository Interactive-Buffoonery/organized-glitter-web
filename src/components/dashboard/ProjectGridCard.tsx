import React, { useCallback } from 'react';
import { cn } from '@/lib/utils';
import { ProjectType } from '@/types/project';
import type { DashboardValidSortField } from '@/features/dashboard/dashboard.constants';
import { formatLibraryDate, formatKitCardDate } from '@/components/shared/libraryPresentation';
import { getSortDate } from './projectsTableUtils';
import { KitDetails } from './KitDetails';
import ProjectThumbnail from './ProjectThumbnail';

interface ProjectGridCardProps {
  project: ProjectType;
  onClick?: () => void;
  onNavigate?: (projectId: string) => void;
  compactColumns?: number;
  sortField?: DashboardValidSortField;
  skipImageLoading?: boolean;
  isRecentlyEdited?: boolean;
}

const ProjectGridCardComponent = ({
  project,
  onClick,
  onNavigate,
  compactColumns,
  sortField,
  skipImageLoading = false,
  isRecentlyEdited = false,
}: ProjectGridCardProps) => {
  const handleClick = useCallback(() => {
    if (onNavigate) {
      onNavigate(project.id);
      return;
    }

    onClick?.();
  }, [onClick, onNavigate, project.id]);

  const cardDate = formatKitCardDate(project);
  const sortDate = getSortDate(project, sortField);

  return (
    <button
      id={`library-item-kit-card-${project.id}`}
      type="button"
      onClick={handleClick}
      className={cn(
        'text-card-foreground focus-visible:ring-ring group flex w-full cursor-pointer flex-col overflow-hidden rounded-xl border text-left transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none',
        isRecentlyEdited
          ? 'border-accent bg-accent/10 ring-accent ring-opacity-50 ring-2'
          : 'border-border bg-card hover:border-primary/20'
      )}
    >
      <span className="sr-only">Open project </span>
      <div className="bg-muted relative aspect-[4/3] min-h-0 w-full">
        <ProjectThumbnail
          imageUrl={project.imageUrl}
          title={project.title}
          skipImageLoading={skipImageLoading}
        />
      </div>

      <div
        className={cn(
          '@container flex w-full min-w-0 flex-1 flex-col',
          compactColumns ? 'py-2' : 'p-3'
        )}
      >
        <div
          className={cn(
            'flex flex-1 flex-col',
            compactColumns ? 'gap-1 px-1.5 @max-[90px]:px-0.75' : 'gap-2'
          )}
        >
          <div className="flex items-start">
            <h3
              className={cn(
                'group-hover:text-link leading-tight font-semibold transition-colors duration-200',
                compactColumns
                  ? 'line-clamp-2 min-h-[2lh] text-[13px] wrap-anywhere @max-[90px]:text-xs'
                  : 'line-clamp-2 text-[15px]'
              )}
            >
              {project.title}
            </h3>
          </div>

          {(!compactColumns || compactColumns <= 2) && project.company?.trim() && (
            <p className="text-muted-foreground truncate text-xs">{project.company}</p>
          )}
          {sortDate?.date && (
            <p className="text-muted-foreground text-xs wrap-anywhere">
              <span className="sr-only">{sortDate.label} </span>
              {formatLibraryDate(sortDate.date)}
            </p>
          )}
          {!sortDate?.date && cardDate && (
            <p className="sr-only">
              {cardDate.label} <span className="whitespace-nowrap">{cardDate.date}</span>
            </p>
          )}
          <KitDetails project={project} columns={compactColumns} />
        </div>
      </div>
    </button>
  );
};

export default React.memo(ProjectGridCardComponent);
