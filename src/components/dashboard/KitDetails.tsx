import { Circle, Square } from 'lucide-react';
import { formatKitMetadata } from '@/components/shared/libraryPresentation';
import type { ProjectStatus, ProjectType } from '@/types/project';
import { PROJECT_FILTER_STATUS_LABEL } from '@/utils/statusColors';

const statusText: Record<ProjectStatus, string> = {
  wishlist: 'text-rose-800 dark:text-rose-300',
  purchased: 'text-sky-800 dark:text-sky-300',
  stash: 'text-orange-800 dark:text-orange-300',
  kitted: 'text-teal-800 dark:text-teal-300',
  progress: 'text-diamond-800 dark:text-diamond-300',
  onhold: 'text-amber-800 dark:text-amber-300',
  completed: 'text-emerald-800 dark:text-emerald-300',
  archived: 'text-muted-foreground',
  destashed: 'text-rose-800 dark:text-rose-300',
};

export function KitDetails({ project }: { project: ProjectType }) {
  const { width, height, drillShape, status } = project;
  const shape = formatKitMetadata({ drillShape: drillShape?.toLowerCase() });
  const Icon = shape === 'Round' ? Circle : shape === 'Square' ? Square : null;
  const size =
    typeof width === 'number' && typeof height === 'number' ? `${width}×${height}` : null;

  return (
    <div className="@container mt-auto w-full">
      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-1 gap-y-0.5 text-[11px] wrap-anywhere @min-[160px]:text-xs">
        <span className={`font-semibold ${statusText[status]}`}>
          {PROJECT_FILTER_STATUS_LABEL[status]}
        </span>
        {(size || drillShape) && (
          <span className="ml-auto flex min-w-0 items-center justify-between gap-1 tabular-nums @max-[120px]:w-full">
            {size}
            {Icon ? (
              <span className="ml-auto shrink-0">
                <Icon className="size-3.5 fill-current" aria-hidden="true" />
                <span className="sr-only">{shape}</span>
              </span>
            ) : (
              drillShape
            )}
          </span>
        )}
      </div>
    </div>
  );
}
