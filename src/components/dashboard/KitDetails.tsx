import { Circle, Square } from 'lucide-react';
import { formatKitMetadata } from '@/components/shared/libraryPresentation';
import type { ProjectStatus, ProjectType } from '@/types/project';
import { PROJECT_FILTER_STATUS_LABEL, PROJECT_STATUS_TEXT } from '@/utils/statusColors';

export function KitStatus({ status }: { status: ProjectStatus }) {
  return (
    <span className={`font-semibold ${PROJECT_STATUS_TEXT[status]}`}>
      {PROJECT_FILTER_STATUS_LABEL[status]}
    </span>
  );
}

export function KitMeasurements({
  project,
  showLabel = false,
  columns = 2,
}: {
  project: ProjectType;
  showLabel?: boolean;
  columns?: number;
}) {
  const { width, height, drillShape } = project;
  const shape = formatKitMetadata({ drillShape: drillShape?.toLowerCase() });
  const Icon = shape === 'Round' ? Circle : shape === 'Square' ? Square : null;
  const compact = !showLabel && columns >= 3;
  const size =
    typeof width === 'number' && typeof height === 'number'
      ? compact
        ? `${width}×${height} cm`
        : `${width} × ${height} cm`
      : null;

  if (!size && !drillShape) return showLabel ? <span className="hidden lg:block lg:w-64" /> : null;

  return (
    <span
      className={
        showLabel
          ? 'flex flex-wrap items-center gap-x-2 tabular-nums lg:grid lg:w-64 lg:grid-cols-2'
          : 'flex w-full flex-wrap items-center justify-between gap-x-1 tabular-nums'
      }
    >
      <span className={showLabel ? 'empty:hidden lg:empty:block' : 'empty:hidden'}>{size}</span>
      {drillShape && (
        <span
          className={
            !showLabel && columns >= 4
              ? 'max-sm:sr-only sm:flex sm:items-center sm:gap-1'
              : 'flex items-center gap-1'
          }
        >
          {Icon && <Icon className="size-3 fill-current" aria-hidden="true" />}
          <span className={compact && Icon ? 'max-sm:sr-only sm:@max-[140px]:sr-only' : undefined}>
            {shape}
          </span>
        </span>
      )}
    </span>
  );
}

export function KitDetails({ project, columns }: { project: ProjectType; columns?: number }) {
  return (
    <div className="@container mt-auto w-full">
      <div className="text-muted-foreground flex flex-col gap-1 text-[11px] wrap-anywhere @min-[160px]:text-xs">
        <KitStatus status={project.status} />
        <KitMeasurements project={project} columns={columns} />
      </div>
    </div>
  );
}
