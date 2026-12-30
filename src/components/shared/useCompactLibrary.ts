import { createContext, useContext, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';

function subscribeToWidth(update: () => void) {
  window.addEventListener('resize', update);
  return () => window.removeEventListener('resize', update);
}

export function useLibraryWidth() {
  return useSyncExternalStore(
    subscribeToWidth,
    () => window.innerWidth,
    () => 1024
  );
}

export type Layout = 'grid' | 'list' | 'table';
export interface Display {
  columns: number;
  layout: Layout;
}
interface CompactDisplay extends Display {
  tablet: boolean;
  sizes: number[];
  setDisplay: (next: Display) => void;
  status: HTMLElement | null;
}

export const DisplayContext = createContext<CompactDisplay | null>(null);
export const useCompactLibrary = () => useContext(DisplayContext);

export function useLibraryPanel(type: 'filters' | 'sort') {
  const compact = useCompactLibrary();
  const direction = compact?.tablet ? 'right' : 'bottom';
  const className = cn(
    type === 'sort'
      ? 'max-h-[90dvh] overflow-hidden pb-[env(safe-area-inset-bottom)]'
      : 'h-[70dvh]',
    compact?.tablet &&
      'inset-y-0 left-auto mt-0 h-dvh max-h-dvh w-96 rounded-none pt-[env(safe-area-inset-top)]'
  );
  return { direction, className } as const;
}
