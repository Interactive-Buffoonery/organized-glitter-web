import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Grid, List, ListOrdered } from 'lucide-react';
import { useLibraryWidth, ViewPicker } from '@/components/shared/CompactLibrary';
import SegmentedControl from '@/components/shared/SegmentedControl';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';

type Layout = 'grid' | 'list' | 'tens';
type Display = { layout: Layout; columns: number };
const options = [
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

export function useBookPageView(bookId: string, accountId: string | undefined, allPhotos: boolean) {
  const width = useLibraryWidth();
  const device = width < 640 ? 'phone' : width < 1024 ? 'tablet' : 'desktop';
  const choices = sizes[device];
  const key = ['page-view', accountId, bookId, device].join('.');
  const [preferences, setPreferences] = useState<Record<string, Display>>({});
  const display: Display = preferences[key] ??
    (accountId ? readDisplay(key, choices) : undefined) ?? {
      layout: allPhotos ? 'grid' : 'tens',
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

export function BookPageView({
  device,
  display,
  choices,
  changeView,
}: ReturnType<typeof useBookPageView>['picker']) {
  const [open, setOpen] = useState(false);
  if (device === 'desktop')
    return (
      <div className="flex items-center gap-3">
        {display.layout === 'grid' && (
          <select
            aria-label="Grid size"
            className="bg-background border-border min-h-11 rounded-md border px-2"
            value={display.columns}
            onChange={event => changeView({ ...display, columns: Number(event.target.value) })}
          >
            {choices.map(size => (
              <option key={size} value={size}>
                {size} across
              </option>
            ))}
          </select>
        )}
        <SegmentedControl<Layout>
          variant="glass"
          ariaLabel="Page view"
          options={[...options]}
          value={display.layout}
          onValueChange={layout => changeView({ ...display, layout })}
          buttonClassName="flex-none"
          className="w-auto"
        />
      </div>
    );
  const tablet = device === 'tablet';
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="min-h-11 flex-1 px-2 sm:flex-none"
        onClick={() => setOpen(true)}
      >
        View
      </Button>
      <Drawer direction={tablet ? 'right' : 'bottom'} open={open} onOpenChange={setOpen}>
        <DrawerContent
          className={
            tablet
              ? 'inset-y-0 left-auto mt-0 h-dvh w-96 rounded-none pt-[env(safe-area-inset-top)]'
              : 'max-h-[90dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]'
          }
        >
          <div className="flex items-center justify-between px-4">
            <DrawerTitle>View</DrawerTitle>
            <button
              type="button"
              className="min-h-11 px-2 font-semibold"
              onClick={() => setOpen(false)}
            >
              Done
            </button>
          </div>
          <DrawerDescription className="sr-only">Choose how to display pages</DrawerDescription>
          <ViewPicker<Layout>
            {...display}
            modes={['grid', 'list', 'tens']}
            sizes={choices}
            setDisplay={changeView}
          />
        </DrawerContent>
      </Drawer>
    </>
  );
}
