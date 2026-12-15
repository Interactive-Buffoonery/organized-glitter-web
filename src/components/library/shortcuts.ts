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
  keyof typeof transitions | 'Pages' | 'Status' | 'Log' | 'Photo' | 'Edit' | 'More';
type Panels = { manage: Shortcut[]; log: Shortcut[] };
const edit: Panels = { manage: ['More'], log: ['Edit'] };
const kits: Record<ProjectStatus, Panels> = {
  wishlist: { manage: ['Purchased', 'More'], log: ['Edit'] },
  purchased: { manage: ['Received', 'More'], log: ['Edit'] },
  stash: { manage: ['Kit up', 'Start', 'More'], log: ['Edit'] },
  kitted: { manage: ['Start', 'More'], log: ['Edit'] },
  progress: { manage: ['Pause', 'Complete', 'More'], log: ['Log', 'Photo'] },
  onhold: { manage: ['Resume', 'Complete', 'More'], log: ['Log', 'Photo'] },
  completed: { manage: ['More'], log: ['Photo', 'Edit'] },
  archived: edit,
  destashed: edit,
};
const books: Panels = { manage: ['Status', 'More'], log: ['Pages', 'Edit'] };
export function panels(item: LibraryItem) {
  return item.kind === 'book' ? books : kits[item.data.status];
}
