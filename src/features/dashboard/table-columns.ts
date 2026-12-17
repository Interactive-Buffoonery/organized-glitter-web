import type { DashboardValidSortField } from './dashboard.constants';

export interface ProjectsTableColumn {
  id: string;
  label: string;
  className?: string;
  headerClassName?: string;
  sortField?: DashboardValidSortField;
}

export const PROJECTS_TABLE_COLUMNS: readonly ProjectsTableColumn[] = [
  { id: 'thumbnail', label: 'Thumbnail', className: 'w-24' },
  { id: 'title', label: 'Kit', sortField: 'kit_name' },
  {
    id: 'status',
    label: 'Status',
    sortField: 'status',
    className: 'w-28',
    headerClassName: 'text-center',
  },
  { id: 'company', label: 'Company', sortField: 'company', className: 'w-[19%]' },
  { id: 'size-shape', label: 'Size · Shape', sortField: 'width', className: 'w-[16%]' },
  { id: 'date', label: 'Latest', className: 'w-[16%]' },
  { id: 'actions', label: '', className: 'w-16' },
] as const;
