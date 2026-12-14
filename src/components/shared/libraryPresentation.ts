import { parseDateOnlyAsLocalDate, parseTimestamp } from '@/utils/date/timezoneUtils';
import type { ProjectType } from '@/types/project';

export function formatKitMetadata(
  project: Partial<Pick<ProjectType, 'company' | 'width' | 'height' | 'drillShape'>>
) {
  return [
    project.company,
    typeof project.width === 'number' && typeof project.height === 'number'
      ? `${project.width}x${project.height}`
      : undefined,
    project.drillShape
      ? project.drillShape[0].toUpperCase() + project.drillShape.slice(1)
      : undefined,
  ]
    .filter(Boolean)
    .join(' · ');
}

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const dateWithYear = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export function formatLibraryDate(value: string, today = new Date()) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? parseDateOnlyAsLocalDate(value)
    : parseTimestamp(value);
  if (!date || Number.isNaN(date.getTime())) return '';
  if (date.toDateString() === today.toDateString()) return 'Today';
  const formatter = date.getFullYear() < today.getFullYear() ? dateWithYear : shortDate;
  return formatter.format(date);
}

export function formatKitCardDate(
  project: Pick<ProjectType, 'status' | 'dateCompleted' | 'updatedAt' | 'createdAt'>,
  today = new Date()
) {
  const completed = project.status === 'completed';
  const value = completed ? project.dateCompleted : project.updatedAt || project.createdAt;
  const formatted = value && formatLibraryDate(value, today);
  return formatted ? { label: completed ? 'Finished' : 'Last updated', date: formatted } : null;
}
