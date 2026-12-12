import { useState } from 'react';
import { useMetadata } from '@/contexts/MetadataContext';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import TimelineDateEditor, { type TimelineDateEditorState } from './timeline/TimelineDateEditor';
import { getVisibleProjectDates, PROJECT_DATES, formatKitDate } from './projectDetailDates';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import type { ProjectType } from '@/types/project';
import { safeKitUrl } from './projectDetailUrl';

export type KitField =
  'size' | 'totalDiamonds' | 'drillShape' | 'colorCount' | 'kitCategory' | 'sourceUrl';

export function ProjectByline({ project }: { project: ProjectType }) {
  const { companies } = useMetadata();
  const href = safeKitUrl(companies.find(company => company.id === project.companyId)?.website_url);
  return (
    <div className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-1.5 text-sm">
      {project.company &&
        (href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground decoration-primary/50 inline-flex min-h-11 items-center font-semibold underline decoration-2 underline-offset-4"
          >
            {project.company}
            <ArrowUpRight aria-hidden="true" className="ml-1 size-3.5" />
          </a>
        ) : (
          <span className="text-foreground font-semibold">{project.company}</span>
        ))}
      {project.company && project.artist && <span aria-hidden="true">·</span>}
      {project.artist && <span>art by {project.artist}</span>}
    </div>
  );
}

export function ProjectSpecs({
  project,
  onEdit,
  disabled = false,
}: {
  project: ProjectType;
  onEdit: (field: KitField) => void;
  disabled?: boolean;
}) {
  const items: { key: KitField; label: string; value?: string }[] = [
    {
      key: 'drillShape',
      label: 'drill shape',
      value: project.drillShape
        ? project.drillShape[0].toUpperCase() + project.drillShape.slice(1)
        : undefined,
    },
    {
      key: 'size',
      label: 'size',
      value:
        project.width && project.height
          ? `${project.width} × ${project.height} cm`
          : project.width
            ? `${project.width} cm wide`
            : project.height
              ? `${project.height} cm tall`
              : undefined,
    },
    { key: 'totalDiamonds', label: 'drills', value: project.totalDiamonds?.toLocaleString() },
    { key: 'colorCount', label: 'colors', value: project.colorCount?.toLocaleString() },
  ];
  return (
    <dl className="text-sm">
      {items.map(({ key, label, value }) => (
        <div key={key} className="flex min-h-11 items-center justify-between gap-4">
          <dt className="text-muted-foreground first-letter:uppercase">{label}</dt>
          <dd className="min-w-0 text-right">
            <Button
              type="button"
              variant="ghost"
              disabled={disabled}
              onClick={() => onEdit(key)}
              aria-label={value ? `Edit ${value} ${label}` : `Add ${label}`}
              className="h-auto min-h-11 max-w-full min-w-11 justify-end px-0 text-right whitespace-normal"
            >
              {value || <span className="text-primary">Add</span>}
            </Button>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function ProjectDateRows({
  project,
  primary = false,
}: {
  project: ProjectType;
  primary?: boolean;
}) {
  const timezone = useUserTimezone();
  const [editor, setEditor] = useState<TimelineDateEditorState | null>(null);
  const activeKey =
    project.status === 'completed'
      ? 'dateCompleted'
      : project.status === 'progress' || project.status === 'onhold'
        ? 'dateStarted'
        : null;
  const visible = getVisibleProjectDates(project);
  const dates = PROJECT_DATES.filter(date =>
    primary
      ? date.key === activeKey
      : date.key !== activeKey &&
        (date.key === 'datePurchased' || date.key === 'dateReceived' || visible.includes(date))
  );
  if (!dates.length) return null;
  return (
    <dl className="text-sm">
      {dates.map(date => {
        const value = project[date.key];
        return (
          <div key={date.key} className="flex min-h-11 items-center justify-between gap-4">
            <dt className="text-muted-foreground">{date.label}</dt>
            <dd>
              <TimelineDateEditor
                dateKey={date.key}
                label={date.label}
                value={value}
                projectId={project.id}
                currentStatus={project.status}
                isSet={Boolean(value)}
                formattedDisplay={value ? formatKitDate(value, timezone) : null}
                emptyDisplay={date.addLabel}
                className="text-foreground decoration-primary/60 min-h-11 min-w-11 font-medium underline first-letter:uppercase"
                editorState={editor}
                onEditorStateChange={setEditor}
              />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
