import { CompactSort, type FieldOption } from '@/components/shared/CompactSort';
import { GridPicker } from '@/components/shared/CompactLibrary';
import { useLibraryPanel } from '@/components/shared/useCompactLibrary';
import { useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription } from '@/components/ui/drawer';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import type { ColoringSortField, ColoringSortDirection } from '@/contexts/ColoringFilterContext';

const options: FieldOption<ColoringSortField>[] = [
  { value: 'date_added', label: 'Date added', order: 'date' },
  { value: 'title', label: 'Title', order: 'text' },
  { value: 'publisher', label: 'Publisher', order: 'text' },
  { value: 'completion', label: 'Progress', order: 'progress' },
  { value: 'last_activity', label: 'Last activity', order: 'date' },
];
export function ColoringSortControl({
  field,
  direction,
  onChange,
}: {
  field: ColoringSortField;
  direction: ColoringSortDirection;
  onChange: (field: ColoringSortField, direction: ColoringSortDirection) => void;
}) {
  const panel = useLibraryPanel('sort');
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const label = `${options.find(option => option.value === field)?.label} (${direction === 'asc' ? 'ascending' : 'descending'})`;
  const choices = (
    <div
      role="group"
      aria-label="Sort coloring books"
      className="p-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
    >
      {options.map(option => (
        <section key={option.value} className="mb-4">
          <h3 className="text-muted-foreground mb-2 text-sm font-semibold">{option.label}</h3>
          <div className="bg-card overflow-hidden rounded-lg border">
            {(['asc', 'desc'] as const).map(nextDirection => (
              <button
                type="button"
                aria-pressed={field === option.value && direction === nextDirection}
                key={nextDirection}
                className="hover:bg-muted focus-visible:ring-ring flex min-h-11 w-full items-center gap-3 border-b px-4 py-3 text-left text-sm last:border-b-0 focus-visible:ring-2"
                onClick={() => {
                  onChange(option.value, nextDirection);
                  setOpen(false);
                }}
              >
                <span
                  aria-hidden="true"
                  className={`size-4 rounded-full border-2 ${field === option.value && direction === nextDirection ? 'border-primary bg-primary' : 'border-muted-foreground'}`}
                />
                {option.label} ({nextDirection === 'asc' ? 'ascending' : 'descending'})
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 max-lg:px-2"
        onClick={() => setOpen(true)}
        aria-label={`${isMobile ? 'Sort & view' : 'Sort coloring books'}. Current sort: ${label}`}
      >
        {isMobile ? (
          'Sort & view'
        ) : (
          <>
            <ArrowUpDown className="size-4" aria-hidden="true" />
            <span className="text-muted-foreground">
              Sort<span className="hidden sm:inline">:</span>
            </span>
            <span className="hidden sm:inline">{label}</span>
          </>
        )}
      </Button>
      {isMobile ? (
        <Drawer direction={panel.direction} open={open} onOpenChange={setOpen}>
          <DrawerContent className={panel.className}>
            <div className="flex items-center justify-between px-4">
              <DrawerTitle>Sort &amp; view</DrawerTitle>
              <button
                type="button"
                className="min-h-11 px-2 font-semibold"
                onClick={() => setOpen(false)}
              >
                Done
              </button>
            </div>
            <DrawerDescription className="sr-only">Choose how books are ordered</DrawerDescription>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <GridPicker />
              <CompactSort
                options={options}
                field={field}
                direction={direction}
                onChange={onChange}
              />
            </div>
          </DrawerContent>
        </Drawer>
      ) : (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent className="flex flex-col p-0 pt-6">
            <SheetTitle className="px-4">Sort books</SheetTitle>
            <SheetDescription className="px-4">Choose how books are ordered</SheetDescription>
            {choices}
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}
