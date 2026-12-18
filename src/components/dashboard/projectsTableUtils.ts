import { formatKitMetadata } from '@/components/shared/libraryPresentation';
import type { DashboardValidSortField } from '@/features/dashboard/dashboard.constants';
import type { ProjectType } from '@/types/project';
import { formatDateOnlyForDisplay } from '@/utils/date/timezoneUtils';

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'numeric',
  day: 'numeric',
  year: 'numeric',
});

const shortMonthFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export const getSizeAndShapeLabel = ({ width, height, drillShape }: ProjectType) =>
  formatKitMetadata({ width, height, drillShape });

export interface LifecycleDate {
  label: string;
  value: string;
}

type LifecycleCandidate = { label: string; date?: string };

const firstAvailable = (
  candidates: LifecycleCandidate[],
  month: 'numeric' | 'short'
): LifecycleDate | null => {
  for (const candidate of candidates) {
    if (!candidate.date) continue;
    const formattedDateOnly = formatDateOnlyForDisplay(
      candidate.date,
      month === 'short' ? 'MMM d, yyyy' : undefined
    );
    if (formattedDateOnly) return { label: candidate.label, value: formattedDateOnly };

    const parsed = new Date(candidate.date);
    if (Number.isNaN(parsed.getTime())) continue;
    return {
      label: candidate.label,
      value: (month === 'short' ? shortMonthFormatter : dateFormatter).format(parsed),
    };
  }
  return null;
};

export const getLifecycleDate = (
  project: ProjectType,
  sortField?: DashboardValidSortField,
  month: 'numeric' | 'short' = 'numeric'
): LifecycleDate | null => {
  const added: LifecycleCandidate = { label: 'Added', date: project.createdAt };
  const purchased: LifecycleCandidate = { label: 'Purchased', date: project.datePurchased };

  if (sortField === 'date_purchased') {
    const purchasedDate = firstAvailable([purchased], month);
    if (purchasedDate) return purchasedDate;
  }

  const received: LifecycleCandidate = { label: 'Received', date: project.dateReceived };
  const started: LifecycleCandidate = { label: 'Started', date: project.dateStarted };
  const finished: LifecycleCandidate = { label: 'Finished', date: project.dateCompleted };

  switch (project.status) {
    case 'wishlist':
      return firstAvailable([added], month);
    case 'purchased':
      return firstAvailable([purchased, added], month);
    case 'stash':
    case 'kitted':
      return firstAvailable([received, purchased, added], month);
    case 'progress':
    case 'onhold':
      return firstAvailable([started, received, purchased, added], month);
    case 'completed':
      return firstAvailable([finished, started, received, purchased, added], month);
    case 'destashed':
      return firstAvailable([purchased, added], month);
    case 'archived':
      return firstAvailable([finished, started, received, purchased, added], month);
    default:
      return firstAvailable([purchased, added], month);
  }
};

export function getSortDate(project: ProjectType, field?: DashboardValidSortField) {
  switch (field) {
    case 'date_purchased':
      return { label: 'Purchased', date: project.datePurchased };
    case 'date_received':
      return { label: 'Received', date: project.dateReceived };
    case 'date_started':
      return { label: 'Started', date: project.dateStarted };
    case 'date_finished':
      return { label: 'Finished', date: project.dateCompleted };
  }
}

export function getListDate(
  project: ProjectType,
  field: DashboardValidSortField | undefined,
  month: 'numeric' | 'short'
) {
  const milestone = getSortDate(project, field);
  return milestone ? firstAvailable([milestone], month) : null;
}
