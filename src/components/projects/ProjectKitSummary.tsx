import { useState, type RefObject } from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { SectionHeading } from '@/components/shared/Section';
import { Button } from '@/components/ui/button';
import { InlineTagManager } from '@/components/tags/InlineTagManager';
import { StatusPopover } from '@/components/shared/StatusPopover';
import { getProjectStatusPresentation, PROJECT_STATUS_OPTIONS } from './projectStatusPresentation';
import { ProjectSpecs, ProjectDateRows, type KitField } from './ProjectDetailFacts';
import KitFieldEditor from './KitFieldEditor';
import { ProjectKitRelations } from './ProjectKitRelations';
import type { KitRelationEditors } from '@/hooks/mutations/useProjectKitRelations';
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
      <ProjectDateRows project={project} primary />
    </div>
  );
}

export function ProjectKitAbout({
  project,
  compact = false,
  relationEditors,
  disabled,
}: {
  project: ProjectType;
  compact?: boolean;
  relationEditors: KitRelationEditors;
  disabled: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [field, setField] = useState<KitField | null>(null);
  const href = safeKitUrl(project.sourceUrl);
  const rows: { field: KitField; label: string; value?: string }[] = [
    {
      field: 'kitCategory',
      label: 'Kit type',
      value:
        project.kitCategory === 'full'
          ? 'Full sized kit'
          : project.kitCategory === 'mini'
            ? 'Mini kit'
            : undefined,
    },
    { field: 'sourceUrl', label: 'Kit link', value: project.sourceUrl },
  ];
  return (
    <section>
      <SectionHeading>
        {compact ? (
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            About this kit
            <ChevronDown className={expanded ? 'size-4 rotate-180' : 'size-4'} />
          </button>
        ) : (
          'About this kit'
        )}
      </SectionHeading>
      <div className={compact && !expanded ? 'max-lg:hidden' : undefined}>
        <ProjectSpecs project={project} onEdit={setField} disabled={disabled} />
        <ProjectDateRows project={project} />
        <dl className="text-sm">
          <ProjectKitRelations project={project} editors={relationEditors} />
          {rows.map(row => (
            <div key={row.field} className="flex min-h-11 items-center justify-between gap-4">
              <dt className="text-muted-foreground shrink-0">{row.label}</dt>
              <dd className="min-w-0 text-right">
                {row.field === 'sourceUrl' && href ? (
                  <div className="flex items-center">
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="decoration-primary/50 inline-flex min-h-11 items-center truncate underline underline-offset-4"
                    >
                      <span className="truncate">{new URL(href).hostname}</span>
                      <ArrowUpRight aria-hidden="true" className="ml-1 size-3.5 shrink-0" />
                    </a>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-11"
                      aria-label="Edit kit link"
                      onClick={() => setField(row.field)}
                    >
                      Edit
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto min-h-11 max-w-full px-0 text-right whitespace-normal"
                    onClick={() => setField(row.field)}
                  >
                    {row.value && <span className="sr-only">Edit</span>}{' '}
                    <span className={row.value ? 'text-foreground' : 'text-primary'}>
                      {row.value || 'Add'}
                    </span>
                    <span className="sr-only"> {row.label.toLowerCase()}</span>
                  </Button>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {field && (
        <KitFieldEditor
          key={`${project.id}:${field}`}
          project={project}
          field={field}
          onClose={() => setField(null)}
        />
      )}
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
