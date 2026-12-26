import { createContext } from 'react';
import type { LibraryItem, Shortcut } from './shortcuts';

export const LibraryContext = createContext<{
  reveal: string | null;
  setReveal: React.Dispatch<React.SetStateAction<string | null>>;
  select: (item: LibraryItem, action: Shortcut, source: HTMLElement) => void;
  preloadEditor: (kind: LibraryItem['kind']) => void;
  userId: string;
  changeKit: (
    data: Extract<LibraryItem, { kind: 'kit' }>['data'],
    next: import('@/types/project').ProjectStatus,
    trigger: HTMLElement
  ) => void;
  changeBook: (
    data: Extract<LibraryItem, { kind: 'book' }>['data'],
    next: import('@/types/pocketbase.types').ColoringBooksStatusOptions,
    trigger: HTMLElement
  ) => void;
  busy: boolean;
  compact: boolean;
} | null>(null);
