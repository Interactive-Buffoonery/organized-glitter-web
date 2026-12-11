import { useState, type RefObject } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SectionHeading } from '@/components/shared/Section';
import { Button } from '@/components/ui/button';
import { InlineTagManager } from '@/components/tags/InlineTagManager';
import { StatusBar } from '@/components/shared/StatusBar';
import {
  getProjectStatusPresentation,
  PROJECT_STATUS_BAR,
  PROJECT_STATUS_MORE,
} from './projectStatusPresentation';
import TimelineDateEditor, { type TimelineDateEditorState } from './timeline/TimelineDateEditor';
import { ProjectSpecStrip, StatusDatePrompt, type KitField } from './ProjectDetailFacts';
import KitFieldEditor from './KitFieldEditor';
import { ProjectKitRelations } from './ProjectKitRelations';
import { getVisibleProjectDates, PROJECT_DATES, formatKitDate } from './projectDetailDates';
import { useUserTimezone } from '@/hooks/useUserTimezone';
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
  const [field, setField] = useState<KitField | null>(null);
  const [dateEditorState, setDateEditorState] = useState<TimelineDateEditorState | null>(null);
  const timezone = useUserTimezone();
  const dates = getVisibleProjectDates(project);
  const editingHiddenDate =
    dateEditorState && !dates.some(date => date.key === dateEditorState.dateKey);
  const visibleDates = editingHiddenDate
    ? PROJECT_DATES.filter(date => dates.includes(date) || date.key === dateEditorState.dateKey)
    : dates;
  return (
    <div>
      <div className="mb-4">
        <StatusBar
          label="Project status"
          options={PROJECT_STATUS_BAR}
          more={PROJECT_STATUS_MORE}
          current={getProjectStatusPresentation(project.status)}
          triggerRef={statusTriggerRef}
          disabled={disabled}
          saving={savingStatus}
          onValueChange={onStatusChange}
        />
      </div>
      <StatusDatePrompt
        project={project}
        disabled={disabled}
        onPickDate={key => setDateEditorState({ projectId: project.id, dateKey: key, draft: '' })}
      />
      <ProjectSpecStrip project={project} onEdit={setField} disabled={disabled} />
      {/* ponytail: same clipped dot gutter as ColoringPageDateLine, so a wrapped line never starts with a dot */}
      <div aria-label="Project dates" className="mt-2 overflow-x-clip">
        <div className="text-muted-foreground -ml-3 flex flex-wrap items-center text-sm">
          {visibleDates.map(date => (
            <span key={date.key} className="relative inline-flex items-center pl-3">
              <span aria-hidden="true" className="absolute left-0 w-3 text-center">
                ·
              </span>
              {project[date.key] && <span className="pl-1">{date.label}</span>}
              <TimelineDateEditor
                dateKey={date.key}
                label={date.label}
                value={project[date.key]}
                projectId={project.id}
                currentStatus={project.status}
                isSet={Boolean(project[date.key])}
                formattedDisplay={
                  project[date.key] ? formatKitDate(project[date.key]!, timezone) : null
                }
                emptyDisplay={date.addLabel}
                className="min-h-11 min-w-11 px-1 not-italic"
                editorState={dateEditorState}
                onEditorStateChange={setDateEditorState}
              />
            </span>
          ))}
        </div>
      </div>
      {field && (
        <KitFieldEditor
          key={`${project.id}:${field}`}
          project={project}
          field={field}
          onClose={() => setField(null)}
        />
      )}
    </div>
  );
}

export function ProjectKitAbout({
  project,
  relationEditors,
}: {
  project: ProjectType;
  relationEditors: KitRelationEditors;
}) {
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
    <section className="border-border/60 border-t pt-6">
      <SectionHeading className="mb-3">About this kit</SectionHeading>
      <dl className="text-sm">
        <ProjectKitRelations project={project} editors={relationEditors} />
        {rows.map(row => (
          <div
            key={row.field}
            className="border-border/40 flex min-h-11 items-center justify-between gap-4 border-b last:border-b-0"
          >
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
    <section className="border-border/60 border-t pt-6">
      <SectionHeading className="mb-3">Tags</SectionHeading>
      <InlineTagManager projectId={project.id} initialTags={project.tags ?? []} />
    </section>
  );
}
