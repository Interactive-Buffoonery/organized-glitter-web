import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Grid, List, ListOrdered } from 'lucide-react';
import { useLibraryWidth } from '@/components/shared/CompactLibrary';

export type Layout = 'grid' | 'list' | 'tens';
type Display = { layout: Layout; columns: number };
export const options = [
  { value: 'grid', label: 'Grid', icon: Grid },
  { value: 'list', label: 'List', icon: List },
  { value: 'tens', label: 'By tens', icon: ListOrdered },
] as const;
const sizes = { phone: [2, 3, 4, 5], tablet: [3, 4, 5, 6], desktop: [4, 6, 8, 10] };

function readDisplay(key: string, choices: number[]): Display | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (choices.includes(saved?.columns) && options.some(option => option.value === saved.layout))
      return saved;
  } catch {
    return;
  }
}

export function useBookPageView(
  bookId: string,
  accountId: string | undefined,
  allPhotos: boolean | undefined
) {
  const [initialPhotos, setInitialPhotos] = useState(allPhotos);
  if (initialPhotos === undefined && allPhotos !== undefined) setInitialPhotos(allPhotos);
  const width = useLibraryWidth();
  const device = width < 640 ? 'phone' : width < 1024 ? 'tablet' : 'desktop';
  const choices = sizes[device];
  const key = ['page-view', accountId, bookId, device].join('.');
  const [preferences, setPreferences] = useState<Record<string, Display>>({});
  const display: Display = preferences[key] ??
    (accountId ? readDisplay(key, choices) : undefined) ?? {
      layout: initialPhotos ? 'grid' : 'tens',
      columns: device === 'desktop' ? 10 : choices[1],
    };
  const toolbar = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const lastPage = useRef<string | undefined>(undefined);

  function changeView(next: Display) {
    const top = toolbar.current?.getBoundingClientRect().bottom ?? 0;
    const visible = (item: Element) => {
      const rect = item.getBoundingClientRect();
      return rect.top >= top - 1 && rect.top < window.innerHeight;
    };
    const last = lastPage.current && document.getElementById(lastPage.current);
    const target =
      last && visible(last)
        ? last
        : Array.from(container.current?.querySelectorAll('a') ?? []).find(visible);
    const before = target?.getBoundingClientRect().top;
    flushSync(() => setPreferences(current => ({ ...current, [key]: next })));
    if (target && before !== undefined) {
      const delta = target.getBoundingClientRect().top - before;
      if (delta) window.scrollBy({ top: delta, behavior: 'instant' });
    }
    try {
      if (accountId) localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Keep this visit's selection when storage is blocked.
    }
  }
  const columns = display.layout === 'tens' ? (device === 'desktop' ? 10 : 5) : display.columns;
  return {
    toolbar,
    container,
    lastPage,
    columns,
    layout: display.layout,
    picker: { device, display, choices, changeView },
  };
}
