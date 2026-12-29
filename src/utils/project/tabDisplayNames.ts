import { ProjectFilterStatus } from '@/types/project';

const TAB_DISPLAY_NAMES: Record<ProjectFilterStatus, string> = {
  everything: 'All projects',
  wishlist: 'Wishlist',
  purchased: 'Purchased',
  stash: 'In stash',
  kitted: 'Kitted up',
  progress: 'In progress',
  onhold: 'On hold',
  completed: 'Completed',
  destashed: 'Destashed',
  archived: 'Archived',
};

/**
 * Check if a ProjectFilterStatus has a valid display name
 *
 * @param status - The ProjectFilterStatus to validate
 * @returns True if status has a valid display name
 */
export const isValidTabStatus = (status: string): status is ProjectFilterStatus => {
  return Object.hasOwn(TAB_DISPLAY_NAMES, status);
};
