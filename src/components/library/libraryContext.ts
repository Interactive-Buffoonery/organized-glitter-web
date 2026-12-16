import { createContext } from 'react';
import type { LibraryItem, Shortcut } from './shortcuts';

export const LibraryContext = createContext<{
  reveal: string | null;
  setReveal: React.Dispatch<React.SetStateAction<string | null>>;
  select: (item: LibraryItem, action: Shortcut, source: HTMLElement) => void;
  busy: boolean;
  compact: boolean;
} | null>(null);
