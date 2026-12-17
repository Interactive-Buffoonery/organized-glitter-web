import { parseDateOnlyAsLocalDate, parseTimestamp } from '@/utils/date/timezoneUtils';
import type { ProjectType } from '@/types/project';

type KitMeasurements = Partial<Pick<ProjectType, 'width' | 'height' | 'drillShape'>>;

export function formatKitMeasurements(
  { width, height, drillShape }: KitMeasurements,
  compact = false
) {
  const size =
    typeof width === 'number' && typeof height === 'number'
      ? `${width}${compact ? '×' : ' × '}${height} cm`
      : null;
  const shape = drillShape?.trim().toLowerCase();
  return { size, shape: shape ? shape[0].toUpperCase() + shape.slice(1) : null };
}

export function formatKitMetadata({
  company,
  ...measurements
}: KitMeasurements & { company?: string }) {
  const { size, shape } = formatKitMeasurements(measurements);
  return [company?.trim(), size, shape].filter(Boolean).join(' · ');
}

export function formatCompanyAndArtist({
  company,
  artist,
}: Pick<ProjectType, 'company' | 'artist'>) {
  return [company?.trim(), artist?.trim() === '-' ? null : artist?.trim()]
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
