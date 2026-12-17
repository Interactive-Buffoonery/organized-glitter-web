import type { DashboardValidSortField } from './dashboard.constants';

export interface ProjectsTableColumn {
  id: string;
  label: string;
  className?: string;
  headerClassName?: string;
  sortField?: DashboardValidSortField;
}

export const PROJECTS_TABLE_COLUMNS: readonly ProjectsTableColumn[] = [
  { id: 'thumbnail', label: 'Kit art', className: 'w-16' },
  { id: 'title', label: 'Kit', sortField: 'kit_name' },
  {
    id: 'status',
    label: 'Status',
    sortField: 'status',
    className: 'w-28',
    headerClassName: 'text-center',
  },
  { id: 'company', label: 'Company', sortField: 'company', className: 'w-[100px] xl:w-[15%]' },
  { id: 'size', label: 'Size', sortField: 'width', className: 'w-[82px] xl:w-[12%]' },
  { id: 'shape', label: 'Drill shape', className: 'w-[68px] whitespace-normal xl:w-[11%]' },
  { id: 'date', label: 'Latest', className: 'w-24 xl:w-[14%]' },
  { id: 'actions', label: '', className: 'w-14' },
] as const;
