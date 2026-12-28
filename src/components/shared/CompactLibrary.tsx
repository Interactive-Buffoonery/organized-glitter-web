import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

import { VIEW_TYPE_STORAGE_KEY } from '@/contexts/FilterContext/types';
import { COLORING_VIEW_TYPE_STORAGE_KEY } from '@/contexts/ColoringFilterContext/types';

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

type Layout = 'grid' | 'list' | 'table';
interface Display {
  columns: number;
  layout: Layout;
}
interface CompactDisplay extends Display {
  tablet: boolean;
  sizes: number[];
  setDisplay: (next: Display) => void;
  status: HTMLElement | null;
}

const DisplayContext = createContext<CompactDisplay | null>(null);
export const useCompactLibrary = () => useContext(DisplayContext);

export function CompactLibrary({
  books,
  userId,
  status,
  children,
}: {
  books: boolean;
  userId: string;
  status: HTMLElement | null;
  children: ReactNode;
}) {
  const width = useLibraryWidth();
  const tablet = width >= 640;
  const sizes = tablet ? [3, 4, 5, 6] : [1, 2, 3, 4];
  const key = ['library', userId, books ? 'books' : 'kits', tablet ? 'tablet' : 'phone'].join('.');
  const [preferences, setPreferences] = useState<Record<string, Display>>({});
  let display = preferences[key];
  if (!display) {
    const fallback = tablet ? (books ? 3 : 4) : 2;
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (
        !saved &&
        localStorage.getItem(books ? COLORING_VIEW_TYPE_STORAGE_KEY : VIEW_TYPE_STORAGE_KEY) ===
          'table'
      ) {
        saved = { layout: 'table' };
      }
    } catch {
      // Browsing still works with blocked or corrupt storage.
    }
    display = {
      columns: sizes.includes(saved?.columns) ? saved.columns : fallback,
      layout: saved?.layout === 'list' || saved?.layout === 'table' ? saved.layout : 'grid',
    };
  }
  function setDisplay(next: Display) {
    setPreferences(previous => ({ ...previous, [key]: next }));
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Keep the selection in memory for this visit.
    }
  }
  return (
    <DisplayContext.Provider
      value={width < 1024 ? { ...display, sizes, setDisplay, status, tablet } : null}
    >
      {children}
    </DisplayContext.Provider>
  );
}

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

export function LibraryStatusPosition({ children }: { children: ReactNode }) {
  const compact = useCompactLibrary();
  if (!compact) return <div data-library-status="">{children}</div>;
  return compact.status && createPortal(children, compact.status);
}

export function GridPicker() {
  const compact = useCompactLibrary();
  if (!compact) return null;
  return <ViewPicker<Layout> {...compact} modes={['grid', 'list', 'table']} />;
}

export function ViewPicker<T extends Layout | 'tens'>({
  columns,
  layout,
  sizes,
  setDisplay,
  modes,
}: {
  columns: number;
  layout: T;
  sizes: number[];
  modes: T[];
  setDisplay: (next: { columns: number; layout: T }) => void;
}) {
  return (
    <div className="space-y-3 px-4 py-3">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="View">
        {modes.map(mode => (
          <Button
            key={mode}
            type="button"
            className="min-h-11 gap-1 px-1"
            aria-pressed={layout === mode}
            variant={layout === mode ? 'default' : 'outline'}
            onClick={() => setDisplay({ columns, layout: mode })}
          >
            {layout === mode && <Check aria-hidden />}
            {{ grid: 'Grid', list: 'List', table: 'Table', tens: 'By tens' }[mode]}
          </Button>
        ))}
      </div>
      {layout === 'grid' && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Grid size</legend>
          <div className="grid grid-cols-4 gap-2">
            {sizes.map(size => {
              const selected = size === columns;
              return (
                <button
                  key={size}
                  type="button"
                  aria-label={size + ' across'}
                  aria-pressed={selected}
                  onClick={() => setDisplay({ columns: size, layout })}
                  className={cn(
                    'focus-visible:ring-ring flex min-h-14 items-center justify-center rounded-xl border focus-visible:ring-2',
                    selected
                      ? 'border-primary bg-primary/15 text-foreground'
                      : 'bg-card text-muted-foreground'
                  )}
                >
                  <span
                    aria-hidden
                    className="grid size-8 gap-[2px]"
                    style={{ gridTemplateColumns: 'repeat(' + size + ',1fr)' }}
                  >
                    {Array.from({ length: size * size }, (_, i) => (
                      <span key={i} className="rounded-[1px] bg-current" />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}
