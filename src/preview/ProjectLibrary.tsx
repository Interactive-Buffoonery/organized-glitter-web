import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import ProjectThumbnail from '@/components/dashboard/ProjectThumbnail';
import { useProjects } from '@/hooks/queries/useProjects';
import { PROJECT_FILTER_STATUS_LABEL } from '@/utils/statusColors';
import { feedback } from './mobile';

const emptyRelations: never[] = [];

export function ProjectLibrary({ userId, projectId }: { userId: string; projectId: string }) {
  const { state } = useLocation();
  const selected = useRef<HTMLAnchorElement>(null);
  const { data, isLoading, isError } = useProjects(
    {
      userId,
      filters: { includeMiniKits: true, includeArchived: true, includeDestashed: true },
      sortField: 'kit_name',
      sortDirection: 'asc',
      currentPage: 1,
      pageSize: 100,
      allPages: true,
    },
    emptyRelations,
    emptyRelations
  );

  useEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest' });
  }, [projectId, data?.projects.length]);

  return (
    <nav className="preview-project-list px-3 pb-4" aria-label="Diamond paintings">
      <h2 className="font-handwritten px-2 py-3 text-3xl">Diamond paintings</h2>
      {isLoading && <p role="status">Loading projects…</p>}
      {isError && <p role="alert">Could not load projects.</p>}
      {data?.projects.map(project => {
        const active = project.id === projectId;
        return (
          <Link
            key={project.id}
            ref={active ? selected : undefined}
            aria-current={active ? 'page' : undefined}
            to={'/projects/' + project.id}
            replace
            state={{ from: state?.from, randomizerState: state?.randomizerState }}
            onClick={() => feedback('selection')}
            className="flex items-center gap-3 rounded-xl p-2"
          >
            <div className="size-14 shrink-0 overflow-hidden rounded-lg">
              <ProjectThumbnail imageUrl={project.imageUrl} title="" />
            </div>
            <div className="min-w-0">
              <div className="line-clamp-2 font-semibold wrap-anywhere">{project.title}</div>
              <div className="text-muted-foreground text-sm">
                {PROJECT_FILTER_STATUS_LABEL[project.status]}
              </div>
            </div>
          </Link>
        );
      })}
    </nav>
  );
}
