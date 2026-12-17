import { formatCompanyAndArtist } from '@/components/shared/libraryPresentation';
import React, { useCallback, useId } from 'react';
import { cn } from '@/lib/utils';
import type { DashboardValidSortField } from '@/features/dashboard/dashboard.constants';
import { ProjectType } from '@/types/project';
import { getLifecycleDate } from './projectsTableUtils';
import { KitMeasurements, KitStatus } from './KitDetails';
import ProjectThumbnail from './ProjectThumbnail';

export const kitTableColumns =
  'grid grid-cols-[minmax(0,1fr)_5rem_4.5rem] items-center max-[360px]:grid-cols-[minmax(0,1fr)_4rem_4.25rem] sm:grid-cols-[minmax(0,1fr)_9rem_8rem]';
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
  const detailsId = useId();

  const openProject = useCallback(() => {
    onNavigate(project.id);
  }, [onNavigate, project.id]);

  const lifecycleDate = getLifecycleDate(project, sortField);
  const companyAndArtist = formatCompanyAndArtist(project);

  return (
    <button
      id={`library-item-kit-table-card-${project.id}`}
      type="button"
      onClick={openProject}
      className={cn(
        'text-card-foreground focus-visible:ring-ring group flex w-full items-center gap-2 overflow-hidden py-3 pr-11! pl-2 text-left [--art-width:36px] focus-visible:ring-2 focus-visible:outline-none max-[360px]:[--art-width:28px]',
        isRecentlyEdited ? 'bg-accent/10' : 'bg-card hover:bg-muted/50'
      )}
      aria-label={`Open project ${project.title}`}
      aria-describedby={detailsId}
    >
      <div className="bg-muted relative size-9 shrink-0 overflow-hidden rounded max-[360px]:size-7">
        <ProjectThumbnail imageUrl={project.imageUrl} title={project.title} />
      </div>
      <div
        id={detailsId}
        className={cn(kitTableColumns, 'library-table-data min-w-0 flex-1 text-xs wrap-anywhere')}
      >
        <div className="min-w-0 space-y-1 pr-1">
          <h3
            title={project.title}
            className="group-hover:text-link text-sm leading-tight font-semibold max-[360px]:text-[13px]"
          >
            {project.title}
          </h3>
          {companyAndArtist && <p className="text-muted-foreground">{companyAndArtist}</p>}
          <KitStatus status={project.status} />
        </div>
        <div className="text-muted-foreground pr-1 max-[360px]:text-[11px] [&>span]:flex-col [&>span]:items-start">
          <KitMeasurements project={project} showLabel />
        </div>
        <div className="text-muted-foreground tabular-nums max-[360px]:text-[11px]">
          {lifecycleDate ? (
            <>
              <span className="block">{lifecycleDate.label}</span> {lifecycleDate.value}
            </>
          ) : (
            '–'
          )}
        </div>
      </div>
    </button>
  );
};

export default React.memo(ProjectTableCardComponent);
