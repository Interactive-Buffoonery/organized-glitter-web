import { useState, type RefObject } from 'react';
import { ChevronDown } from 'lucide-react';
import { SectionHeading } from '@/components/shared/Section';
import { Button } from '@/components/ui/button';
import { InlineTagManager } from '@/components/tags/InlineTagManager';
import { StatusPopover } from '@/components/shared/StatusPopover';
import { getProjectStatusPresentation, PROJECT_STATUS_OPTIONS } from './projectStatusPresentation';
import { ProjectDateRows } from './ProjectDetailFacts';
import { formatKitDate } from './projectDetailDates';
import { BookFields } from '@/components/coloring/detail/ColoringBookDetailsSection';
import type { ColoringBookMetadataItem } from '@/components/coloring/detail/coloringBookDetailData';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import type { ProjectStatus, ProjectType } from '@/types/project';
import { safeKitUrl } from './projectDetailUrl';

export function ProjectStatusSummary({
  project,
  onStatusChange,
  statusTriggerRef,
  disabled = false,
  savingStatus,
}: {
  project: ProjectType;
  onStatusChange: (status: ProjectStatus) => void;
  statusTriggerRef?: RefObject<HTMLButtonElement | null>;
  disabled?: boolean;
  savingStatus: boolean;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="shrink-0 font-semibold">Kit status</span>
        <StatusPopover
          label="Kit status"
          align="end"
          options={PROJECT_STATUS_OPTIONS}
          current={getProjectStatusPresentation(project.status)}
          triggerRef={statusTriggerRef}
          pending={disabled}
          saving={savingStatus}
          onChange={onStatusChange}
        />
      </div>
      <ProjectDateRows project={project} />
    </div>
  );
}

export function ProjectKitAbout({
  project,
  compact = false,
  onEdit,
}: {
  project: ProjectType;
  compact?: boolean;
  onEdit: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const timezone = useUserTimezone();
  const href = safeKitUrl(project.sourceUrl);
  const date = (value?: string) => {
    const formatted = value ? formatKitDate(value, timezone) : null;
    return formatted ? [formatted.day, formatted.year].filter(Boolean).join(', ') : undefined;
  };
  const items: ColoringBookMetadataItem[] = [
    {
      label: 'Drill shape',
      value:
        project.drillShape && project.drillShape[0].toUpperCase() + project.drillShape.slice(1),
    },
    {
      label: 'Size',
      value:
        project.width && project.height
          ? `${project.width} × ${project.height} cm`
          : project.width
            ? `${project.width} cm wide`
            : project.height
              ? `${project.height} cm tall`
              : undefined,
    },
    { label: 'Drills', value: project.totalDiamonds?.toLocaleString() },
    { label: 'Colors', value: project.colorCount?.toLocaleString() },
    { label: 'Company', value: project.company },
    { label: 'Artist', value: project.artist },
    {
      label: 'Kit type',
      value:
        project.kitCategory === 'full'
          ? 'Full sized kit'
          : project.kitCategory === 'mini'
            ? 'Mini kit'
            : undefined,
    },
    { label: 'Kit link', value: href ? new URL(href).hostname : project.sourceUrl, href },
    { label: 'Bought', value: date(project.datePurchased) },
    { label: 'Arrived', value: date(project.dateReceived) },
  ];
  return (
    <section>
      {compact ? (
        <SectionHeading>
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            About this kit
            <ChevronDown className={expanded ? 'size-4 rotate-180' : 'size-4'} />
          </button>
        </SectionHeading>
      ) : (
        <div className="mb-2 flex items-center justify-between gap-3">
          <SectionHeading>About this kit</SectionHeading>
          <Button
            type="button"
            variant="link"
            className="h-auto p-0"
            aria-label="Edit kit details"
            onClick={onEdit}
          >
            Edit
          </Button>
        </div>
      )}
      <div className={compact && !expanded ? 'max-lg:hidden' : undefined}>
        <BookFields items={items} onEdit={onEdit} />
      </div>
    </section>
  );
}

export function ProjectKitTags({ project }: { project: ProjectType }) {
  return (
    <section>
      <SectionHeading className="mb-3">Tags</SectionHeading>
      <InlineTagManager projectId={project.id} initialTags={project.tags ?? []} />
    </section>
  );
}
