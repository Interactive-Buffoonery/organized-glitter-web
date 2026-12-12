import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import TimelineDateEditor, { type TimelineDateEditorState } from './timeline/TimelineDateEditor';
import { PROJECT_DATES } from './projectDetailDates';
import { formatDetailDate } from '@/components/shared/detailDates';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import type { ProjectType } from '@/types/project';
import { safeKitUrl } from './projectDetailUrl';

export function ProjectByline({
  project,
  companyWebsite,
}: {
  project: ProjectType;
  companyWebsite?: string;
}) {
  const href = safeKitUrl(companyWebsite);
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

export function ProjectDateRows({ project }: { project: ProjectType }) {
  const timezone = useUserTimezone();
  const [editor, setEditor] = useState<TimelineDateEditorState | null>(null);
  const started = ['progress', 'onhold', 'completed'].includes(project.status);
  const dates = PROJECT_DATES.filter(date => started || project[date.key]);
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
                formattedDisplay={value ? formatDetailDate(value, timezone) : null}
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
