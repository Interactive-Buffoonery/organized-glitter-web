import { SORT_FIELD_TO_FRIENDLY_NAME, type DashboardValidSortField } from './dashboard.constants';

export type SortDirection = 'asc' | 'desc';

export interface SortOption {
  id: string;
  field: DashboardValidSortField;
  direction: SortDirection;
  label: string;
  subtitle: string;
}

export interface SortOptionGroup {
  id: string;
  heading: string;
  options: SortOption[];
}

export const SORT_OPTION_GROUPS: SortOptionGroup[] = [
  {
    id: 'activity',
    heading: 'Recent activity',
    options: [
      {
        id: 'last_updated_desc',
        field: 'last_updated',
        direction: 'desc',
        label: 'Last updated',
        subtitle: 'Most recently changed first',
      },
      {
        id: 'last_updated_asc',
        field: 'last_updated',
        direction: 'asc',
        label: 'Oldest activity',
        subtitle: 'Longest since last change',
      },
    ],
  },
  {
    id: 'date',
    heading: 'By date',
    options: [
      {
        id: 'date_purchased_desc',
        field: 'date_purchased',
        direction: 'desc',
        label: 'Recently purchased',
        subtitle: 'Newest purchases first',
      },
      {
        id: 'date_purchased_asc',
        field: 'date_purchased',
        direction: 'asc',
        label: 'Earliest purchased',
        subtitle: 'Oldest purchases first',
      },
      {
        id: 'date_started_desc',
        field: 'date_started',
        direction: 'desc',
        label: 'Recently started',
        subtitle: 'Most recently started',
      },
      {
        id: 'date_started_asc',
        field: 'date_started',
        direction: 'asc',
        label: 'Earliest started',
        subtitle: 'Started longest ago',
      },
      {
        id: 'date_finished_desc',
        field: 'date_finished',
        direction: 'desc',
        label: 'Recently finished',
        subtitle: 'Most recently completed',
      },
      {
        id: 'date_finished_asc',
        field: 'date_finished',
        direction: 'asc',
        label: 'Earliest finished',
        subtitle: 'Finished longest ago',
      },
      {
        id: 'date_received_desc',
        field: 'date_received',
        direction: 'desc',
        label: 'Recently received',
        subtitle: 'Most recently delivered',
      },
      {
        id: 'date_received_asc',
        field: 'date_received',
        direction: 'asc',
        label: 'Earliest received',
        subtitle: 'Received longest ago',
      },
    ],
  },
  {
    id: 'name',
    heading: 'By name',
    options: [
      {
        id: 'kit_name_asc',
        field: 'kit_name',
        direction: 'asc',
        label: 'Kit name (A → Z)',
        subtitle: 'Alphabetical',
      },
      {
        id: 'kit_name_desc',
        field: 'kit_name',
        direction: 'desc',
        label: 'Kit name (Z → A)',
        subtitle: 'Reverse alphabetical',
      },
      {
        id: 'company_asc',
        field: 'company',
        direction: 'asc',
        label: 'Company (A → Z)',
        subtitle: 'Grouped by brand',
      },
      {
        id: 'company_desc',
        field: 'company',
        direction: 'desc',
        label: 'Company (Z → A)',
        subtitle: 'Grouped by brand',
      },
      {
        id: 'artist_asc',
        field: 'artist',
        direction: 'asc',
        label: 'Artist (A → Z)',
        subtitle: 'Grouped by designer',
      },
      {
        id: 'artist_desc',
        field: 'artist',
        direction: 'desc',
        label: 'Artist (Z → A)',
        subtitle: 'Grouped by designer',
      },
    ],
  },
  {
    id: 'attribute',
    heading: 'By attribute',
    options: [
      {
        id: 'status_asc',
        field: 'status',
        direction: 'asc',
        label: 'Status',
        subtitle: 'Wishlist → Completed',
      },
      {
        id: 'status_desc',
        field: 'status',
        direction: 'desc',
        label: 'Status (reverse)',
        subtitle: 'Completed → Wishlist',
      },
      {
        id: 'width_desc',
        field: 'width',
        direction: 'desc',
        label: 'Width (largest first)',
        subtitle: 'Biggest kits at the top',
      },
      {
        id: 'width_asc',
        field: 'width',
        direction: 'asc',
        label: 'Width (smallest first)',
        subtitle: 'Smallest kits at the top',
      },
    ],
  },
];

const ALL_OPTIONS: SortOption[] = SORT_OPTION_GROUPS.flatMap(group => group.options);

const OPTION_BY_FIELD_AND_DIRECTION = new Map<string, SortOption>(
  ALL_OPTIONS.map(option => [`${option.field}:${option.direction}`, option])
);

export const findSortOption = (
  field: DashboardValidSortField,
  direction: SortDirection
): SortOption => {
  const match = OPTION_BY_FIELD_AND_DIRECTION.get(`${field}:${direction}`);
  if (match) return match;
  const friendlyField = SORT_FIELD_TO_FRIENDLY_NAME[field] ?? field;
  return {
    id: `${field}_${direction}_synthetic`,
    field,
    direction,
    label: `${friendlyField} (${direction === 'asc' ? 'A → Z' : 'Z → A'})`,
    subtitle: '',
  };
};
