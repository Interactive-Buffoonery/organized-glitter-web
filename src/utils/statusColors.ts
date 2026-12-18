import type { ProjectFilterStatus, ProjectStatus } from '@/types/project';
import type {
  ColoringBooksStatusOptions,
  ColoringPagesStatusOptions,
} from '@/types/pocketbase.types';

export const PROJECT_FILTER_STATUS_LABEL: Record<ProjectFilterStatus, string> = {
  everything: 'All',
  wishlist: 'Wishlist',
  purchased: 'Purchased',
  stash: 'In stash',
  kitted: 'Kitted',
  progress: 'In progress',
  onhold: 'On hold',
  completed: 'Completed',
  archived: 'Archived',
  destashed: 'Destashed',
};

export const PROJECT_STATUS_TEXT: Record<ProjectStatus, string> = {
  wishlist: 'text-rose-800 dark:text-rose-300',
  purchased: 'text-sky-800 dark:text-sky-300',
  stash: 'text-orange-800 dark:text-orange-300',
  kitted: 'text-teal-800 dark:text-teal-300',
  progress: 'text-diamond-800 dark:text-diamond-300',
  onhold: 'text-amber-800 dark:text-amber-300',
  completed: 'text-emerald-800 dark:text-emerald-300',
  archived: 'text-muted-foreground',
  destashed: 'text-rose-800 dark:text-rose-300',
};

export const PROJECT_STATUS_DOT: Record<ProjectStatus, string> = {
  wishlist: 'bg-rose-500',
  purchased: 'bg-sky-500',
  stash: 'bg-orange-500',
  kitted: 'bg-teal-500',
  progress: 'bg-diamond-500',
  onhold: 'bg-amber-500',
  completed: 'bg-emerald-500',
  archived: 'bg-muted-foreground',
  destashed: 'bg-rose-500',
};

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  wishlist: 'Wishlist',
  purchased: 'Purchased - Not Received',
  stash: 'In Stash',
  kitted: 'Kitted Up, Not Started',
  progress: 'In Progress',
  onhold: 'On Hold',
  completed: 'Completed',
  archived: 'Archived',
  destashed: 'Destashed',
};

export const COLORING_BOOK_STATUS_DOT: Record<ColoringBooksStatusOptions, string> = {
  wishlist: PROJECT_STATUS_DOT.wishlist,
  purchased: PROJECT_STATUS_DOT.purchased,
  in_stash: PROJECT_STATUS_DOT.stash,
  in_progress: PROJECT_STATUS_DOT.progress,
  completed: PROJECT_STATUS_DOT.completed,
  archived: PROJECT_STATUS_DOT.archived,
  destashed: PROJECT_STATUS_DOT.destashed,
};

export const COLORING_PAGE_STATUS_DOT: Record<ColoringPagesStatusOptions, string> = {
  not_started: 'bg-muted-foreground',
  palette_chosen: PROJECT_STATUS_DOT.purchased,
  in_progress: PROJECT_STATUS_DOT.progress,
  on_hold: PROJECT_STATUS_DOT.onhold,
  completed: PROJECT_STATUS_DOT.completed,
};

export const COLORING_PAGE_STATUS_ICON_TEXT: Record<ColoringPagesStatusOptions, string> = {
  not_started: 'text-foreground',
  palette_chosen: 'text-sky-600 dark:text-sky-400',
  in_progress: 'text-diamond-600 dark:text-diamond-400',
  on_hold: 'text-amber-600 dark:text-amber-400',
  completed: 'text-emerald-600 dark:text-emerald-400',
};

export const COLORING_BOOK_STATUS_LABEL: Record<ColoringBooksStatusOptions, string> = {
  wishlist: 'Wishlist',
  purchased: 'Purchased',
  in_stash: 'In library',
  in_progress: 'In progress',
  completed: 'Completed',
  archived: 'Archived',
  destashed: 'Destashed',
};

export function getColoringBookStatusLabel(status: ColoringBooksStatusOptions): string {
  return COLORING_BOOK_STATUS_LABEL[status];
}

export const COLORING_PAGE_STATUS_LABEL: Record<ColoringPagesStatusOptions, string> = {
  not_started: 'Not started',
  palette_chosen: 'Palette chosen',
  in_progress: 'In progress',
  on_hold: 'On hold',
  completed: 'Completed',
};

export function getColoringPageStatusLabel(status: ColoringPagesStatusOptions): string {
  return COLORING_PAGE_STATUS_LABEL[status];
}
