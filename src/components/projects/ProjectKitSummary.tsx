import { betaFeature } from '@/lib/releaseFeatures';
import { useState, type RefObject } from 'react';
import { ChevronDown, Star } from 'lucide-react';
import { SectionHeading } from '@/components/shared/Section';
import { Button } from '@/components/ui/button';
import { InlineTagManager } from '@/components/tags/InlineTagManager';
import { StatusPopover } from '@/components/shared/StatusPopover';
import { getProjectStatusPresentation, PROJECT_STATUS_OPTIONS } from './projectStatusPresentation';
import { ProjectDateRows } from './ProjectDetailFacts';
import { formatDetailDateText } from '@/components/shared/detailDates';
import { DetailFields, type DetailFieldItem } from '@/components/shared/DetailFields';
import { useProjectTagsPending } from '@/hooks/mutations/useProjectTagMutation';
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
  const tagsPending = useProjectTagsPending(project.id);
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
          pending={disabled || tagsPending}
          saving={savingStatus}
          onChange={onStatusChange}
        />
      </div>
      <ProjectDateRows project={project} />
      {!!import.meta.env.OG_BETA_FEATURES && betaFeature('og-kit-details') && project.outcome && (
        <dl className="flex justify-between gap-3 py-1 text-sm">
          <dt className="text-muted-foreground">Outcome</dt>
          <dd>{project.outcome === 'kept' ? 'Kept' : 'Gifted'}</dd>
        </dl>
      )}
    </div>
  );
}

function kitCostRows(project: ProjectType): DetailFieldItem[] {
  const amounts = [
    ['Price', project.price],
    ['Shipping', project.shippingCost],
    ['Tax', project.tax],
    ['Total paid', project.totalPaid],
  ] as const;
  const currency = project.currency;
  const format = new Intl.NumberFormat(undefined, {
    ...(currency && /^[A-Z]{3}$/.test(currency)
      ? { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }
      : {}),
    maximumFractionDigits: 12,
  });
  const rows = amounts.flatMap(([label, value]) =>
    value == null ? [] : [{ label, value: format.format(value) }]
  );
  return rows.length && currency ? [...rows, { label: 'Currency', value: currency }] : rows;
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
  const items: DetailFieldItem[] = [
    {
      label: 'Drill shape',
      value:
        project.drillShape && project.drillShape[0].toUpperCase() + project.drillShape.slice(1),
    },
    {
      label: 'Drill coverage',
      value:
        !!import.meta.env.OG_BETA_FEATURES &&
        betaFeature('og-kit-details') &&
        project.drillCoverage &&
        (project.drillCoverage === 'full' ? 'Full drill' : 'Partial drill'),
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
    ...(!!import.meta.env.OG_BETA_FEATURES && betaFeature('og-kit-details')
      ? kitCostRows(project)
      : []),
    {
      label: 'Rating',
      value:
        !!import.meta.env.OG_BETA_FEATURES && betaFeature('og-kit-details') && project.rating ? (
          <span className="inline-flex items-center gap-1">
            <span aria-hidden className="inline-flex">
              {[1, 2, 3, 4, 5].map(stars => (
                <Star
                  key={stars}
                  className={
                    stars <= (project.rating ?? 0)
                      ? 'text-primary size-4 fill-current'
                      : 'text-muted-foreground/40 size-4 fill-current'
                  }
                />
              ))}
            </span>
            {project.rating} of 5
          </span>
        ) : undefined,
    },
    { label: 'Bought', value: formatDetailDateText(project.datePurchased, timezone) },
    { label: 'Arrived', value: formatDetailDateText(project.dateReceived, timezone) },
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
        <DetailFields items={items} onEdit={onEdit} />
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
