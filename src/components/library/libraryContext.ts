import { createContext } from 'react';
import type { SwipeSide } from '@/features/overview/homeSwipe';
import type { LibraryItem, Shortcut } from './shortcuts';

export type Reveal = { key: string; side: SwipeSide };
export const LibraryContext = createContext<{
  reveal: Reveal | null;
  setReveal: React.Dispatch<React.SetStateAction<Reveal | null>>;
  select: (item: LibraryItem, action: Shortcut, source: HTMLElement) => void;
  busy: boolean;
  grid: boolean;
} | null>(null);
