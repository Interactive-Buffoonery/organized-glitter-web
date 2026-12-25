import { Project } from './project';
import { ProjectFilterStatus } from './project-status';
import { DashboardValidSortField } from '@/features/dashboard/dashboard.constants';

export interface ProjectFilters {
  status?: ProjectFilterStatus;
  /** Filter by company ID */
  company?: string;
  /** Filter by artist ID */
  artist?: string;
  drillShape?: string;
  yearFinished?: string;
  includeMiniKits?: boolean;
  includeDestashed?: boolean;
  includeArchived?: boolean;
  /** Search term for title and notes */
  searchTerm?: string;
  /** When true, perform broader contains search across multiple fields (slower) */
  searchAllFields?: boolean;
  /** Selected tag IDs */
  selectedTags?: string[];
  /** User ID for data isolation */
  userId: string;
}

/**
 * Filter criteria minus userId. Used for query keys, where userId is keyed
 * separately and should not be duplicated inside the filter payload.
 */
export type ProjectFilterCriteria = Omit<ProjectFilters, 'userId'>;

export interface ProjectSort {
  field: DashboardValidSortField;
  direction: 'asc' | 'desc';
}

export interface ProjectQueryOptions {
  checkTableColumns?: boolean;
  filters: ProjectFilters;
  sort: ProjectSort;
  /** Page number (1-based) */
  page: number;
  pageSize: number;
  expand?: ProjectExpandOptions;
}

export interface ProjectExpandOptions {
  tags?: boolean;
  company?: boolean;
  artist?: boolean;
  user?: boolean;
}

export interface ProjectQueryResult {
  tableColumns?: { company: boolean; size: boolean; shape: boolean };
  projects: Project[];
  /** Total number of items. When totalItemsIsEstimate is true this is a lower bound (items.length) because PocketBase's skipTotal optimization suppressed the count query. */
  totalItems: number;
  /** True when totalItems was derived from items.length because PocketBase returned -1 under skipTotal and the page was full. UI should display a "+" suffix. */
  totalItemsIsEstimate: boolean;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

/**
 * Status breakdown for dashboard counters
 */
export interface StatusBreakdown {
  wishlist: number;
  purchased: number;
  stash: number;
  kitted: number;
  progress: number;
  onhold: number;
  completed: number;
  archived: number;
  destashed: number;
}

export interface BatchStatusCountResult {
  counts: StatusBreakdown;
  /** Total across all statuses */
  total: number;
  /** Query execution duration in milliseconds */
  queryDuration?: number;
  /** Optimization method used */
  optimization?: string;
}
