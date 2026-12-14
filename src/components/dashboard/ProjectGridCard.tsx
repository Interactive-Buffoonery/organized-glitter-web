import React, { useCallback } from 'react';
import { cn } from '@/lib/utils';
import { ProjectType } from '@/types/project';
import type { DashboardValidSortField } from '@/features/dashboard/dashboard.constants';
import {
  formatLibraryDate,
  formatKitCardDate,
  formatKitMetadata,
} from '@/components/shared/libraryPresentation';
import { StatusPill } from '@/components/shared/StatusPill';
import { PROJECT_STATUS_DOT, PROJECT_FILTER_STATUS_LABEL } from '@/utils/statusColors';
import ProjectThumbnail from './ProjectThumbnail';

interface ProjectGridCardProps {
  project: ProjectType;
  onClick?: () => void;
  onNavigate?: (projectId: string) => void;
  compactColumns?: number;
  compactSort?: DashboardValidSortField;
  skipImageLoading?: boolean;
  isRecentlyEdited?: boolean;
}

function getSortDate(project: ProjectType, field: DashboardValidSortField) {
  switch (field) {
    case 'date_purchased':
      return project.datePurchased;
    case 'date_received':
      return project.dateReceived;
    case 'date_started':
      return project.dateStarted;
    case 'date_finished':
      return project.dateCompleted;
  }
}

const ProjectGridCardComponent = ({
  project,
  onClick,
  onNavigate,
  compactColumns,
  compactSort,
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

  const metadata = formatKitMetadata(project);
  const cardDate = formatKitCardDate(project);
  const sortDate = compactSort && getSortDate(project, compactSort);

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
      <div className="bg-muted relative aspect-[4/3] w-full">
        <ProjectThumbnail
          imageUrl={project.imageUrl}
          title={project.title}
          skipImageLoading={skipImageLoading}
        />
      </div>

      <div className={cn('w-full min-w-0', compactColumns ? 'px-1.5 py-2' : 'p-3')}>
        <div className={compactColumns ? 'space-y-1' : 'space-y-2'}>
          <div className={cn('flex items-start', !compactColumns && 'min-h-9')}>
            <h3
              className={cn(
                'group-hover:text-link leading-tight font-semibold transition-colors duration-200',
                compactColumns ? 'line-clamp-2 text-[13px] wrap-anywhere' : 'line-clamp-2 text-sm'
              )}
            >
              {project.title}
            </h3>
          </div>

          {(!compactColumns || compactColumns <= 2) && (
            <p
              data-testid="grid-metadata-line"
              className="text-muted-foreground h-5 truncate text-xs"
            >
              {metadata}
            </p>
          )}

          {sortDate && (
            <p className="text-muted-foreground text-xs wrap-anywhere">
              {formatLibraryDate(sortDate)}
            </p>
          )}
          <div className={compactColumns ? 'sr-only' : 'flex flex-col items-start gap-2'}>
            <StatusPill
              label={PROJECT_FILTER_STATUS_LABEL[project.status]}
              dotClassName={PROJECT_STATUS_DOT[project.status]}
            />
            {cardDate && (
              <p className="text-muted-foreground text-xs">
                {cardDate.label} <span className="whitespace-nowrap">{cardDate.date}</span>
              </p>
            )}
          </div>
        </div>
      </div>
    </button>
  );
};

export default React.memo(ProjectGridCardComponent);
