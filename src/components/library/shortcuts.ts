import type { ProjectType, ProjectStatus } from '@/types/project';
import type { ColoringBookCardData } from '@/components/coloring/coloringBookCardTypes';

export type LibraryItem =
  { kind: 'kit'; data: ProjectType } | { kind: 'book'; data: ColoringBookCardData };
export const transitions = {
  Purchased: 'purchased',
  Received: 'stash',
  'Kit up': 'kitted',
  Start: 'progress',
  Resume: 'progress',
  Pause: 'onhold',
  Complete: 'completed',
} as const satisfies Record<string, ProjectStatus>;
export type Shortcut =
  keyof typeof transitions | 'Pages' | 'Status' | 'Log' | 'Photo' | 'Edit' | 'More' | 'Collection';
// The first two menu actions are also available directly on the row.
const kits: Record<ProjectStatus, Shortcut[]> = {
  wishlist: ['Purchased', 'Edit'],
  purchased: ['Received', 'Edit'],
  stash: ['Kit up', 'Start', 'Edit'],
  kitted: ['Start', 'Edit'],
  progress: ['Log', 'Photo', 'Pause', 'Complete', 'Edit'],
  onhold: ['Resume', 'Log', 'Photo', 'Complete', 'Edit'],
  completed: ['Photo', 'Edit'],
  archived: ['Edit'],
  destashed: ['Edit'],
};
const books: Shortcut[] = ['Pages', 'Status', 'Edit'];
export function menuActions(item: LibraryItem) {
  return item.kind === 'book' ? books : kits[item.data.status];
}

export function swipeShortcuts(actions: Shortcut[]): Shortcut[] {
  return actions.length > 2 ? [actions[0], actions[1], 'More'] : actions;
}
