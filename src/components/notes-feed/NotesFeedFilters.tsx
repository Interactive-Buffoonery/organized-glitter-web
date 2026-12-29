import { useState } from 'react';
import { ChevronDown, Grid2X2, List, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { textLinkActionClass } from '@/components/ui/variants';
import { useIsMobile, useMobileDevice } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import type { useNotesJournalUrl } from './useNotesJournalUrl';
import { MonthIndex, NotesSearch, type ArchiveControls } from './NotesArchiveNav';

export type NotesFeedTab = 'all' | 'diamond' | 'coloring';

export interface NotesFeedFilterState extends ArchiveControls {
  grid: boolean;
  onGrid: () => void;
  craft: NotesFeedTab;
  canUseDiamond: boolean;
  canUseColoring: boolean;
  year: string;
  journal: ReturnType<typeof useNotesJournalUrl>;
  sourceKey: string;
  photosOnly: boolean;
  sources: Array<{ key: string; title: string }>;
  hasActiveFilters: boolean;
  activePopoverFilterCount: number;
  onCraftChange: (craft: NotesFeedTab) => void;
  onYearChange: (year: string) => void;
  onSourceChange: (sourceKey: string) => void;
  onPhotosOnlyChange: (photosOnly: boolean) => void;
  onClearFilters: () => void;
}

const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: 8 }, (_, index) => String(currentYear - index));

const CRAFT_OPTIONS: ReadonlyArray<{
  value: NotesFeedTab;
  label: string;
  compactLabel: string;
}> = [
  { value: 'all', label: 'All', compactLabel: 'All' },
  { value: 'diamond', label: 'Diamond paintings', compactLabel: 'Diamond' },
  { value: 'coloring', label: 'Coloring pages', compactLabel: 'Coloring' },
];

function NotesFeedFilterFields({
  year,
  journal,
  sourceKey,
  photosOnly,
  sources,
  hasActiveFilters,
  onYearChange,
  onSourceChange,
  onPhotosOnlyChange,
  onClearFilters,
  idPrefix,
}: Pick<
  NotesFeedFilterState,
  | 'year'
  | 'journal'
  | 'sourceKey'
  | 'photosOnly'
  | 'sources'
  | 'hasActiveFilters'
  | 'onYearChange'
  | 'onSourceChange'
  | 'onPhotosOnlyChange'
  | 'onClearFilters'
> & { idPrefix: string }) {
  const photosCheckboxId = `${idPrefix}-photos-only`;
  const years = year !== 'all' && !YEARS.includes(year) ? [year, ...YEARS] : YEARS;

  return (
    <div className="space-y-3">
      <div
        className={cn(
          'grid gap-2',
          journal.enabled && !journal.dates && 'grid-cols-[minmax(0,1fr)_7rem]'
        )}
      >
        <Select value={sourceKey} onValueChange={onSourceChange}>
          <SelectTrigger aria-label="Filter notes by project or book" className="w-full min-w-0">
            <SelectValue placeholder="Project or book" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All projects and books</SelectItem>
            {sources.map(source => (
              <SelectItem key={source.key} value={source.key}>
                {source.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!journal.dates && (
          <Select value={year} onValueChange={onYearChange}>
            <SelectTrigger aria-label="Filter notes by year" className="w-full">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All years</SelectItem>
              {years.map(option => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <label
        htmlFor={photosCheckboxId}
        className="text-foreground flex min-h-11 cursor-pointer items-center gap-2.5 text-sm select-none"
      >
        <Checkbox
          id={photosCheckboxId}
          checked={photosOnly}
          onCheckedChange={checked => onPhotosOnlyChange(checked === true)}
          className="rounded-[4px]"
        />
        <span>With photos only</span>
      </label>

      {journal.enabled && (
        <div className="flex flex-wrap gap-x-4">
          {(
            [
              ['includeArchived', 'Include archived'],
              ['includeDestashed', 'Include destashed'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
              <Checkbox
                checked={journal[key]}
                onCheckedChange={checked => journal.set({ [key]: checked === true })}
              />
              {label}
            </label>
          ))}
        </div>
      )}

      {hasActiveFilters ? (
        <button type="button" onClick={onClearFilters} className={textLinkActionClass}>
          {journal.enabled ? 'Clear all' : 'Clear filters'}
        </button>
      ) : null}
    </div>
  );
}

export function NotesFeedToolbar({ filters }: { filters: NotesFeedFilterState }) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const showCraftFilter = filters.canUseDiamond && filters.canUseColoring;

  const filterButtonLabel =
    filters.activePopoverFilterCount > 0
      ? `Filter (${filters.activePopoverFilterCount})`
      : 'Filter';

  const filterTrigger = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={isMobile ? () => setOpen(true) : undefined}
      className={cn(
        'gap-1 px-1 max-sm:min-h-11 pointer-coarse:min-h-11',
        filters.activePopoverFilterCount > 0
          ? 'text-foreground font-semibold'
          : 'text-muted-foreground'
      )}
    >
      <SlidersHorizontal className="size-3.5" aria-hidden="true" />
      <span className="sr-only">{filterButtonLabel}</span>
      <span aria-hidden>
        Filters
        {filters.activePopoverFilterCount ? ' (' + filters.activePopoverFilterCount + ')' : ''}
      </span>
    </Button>
  );

  return (
    <div className="border-border flex flex-wrap items-center justify-between gap-1 border-b">
      {showCraftFilter ? (
        <div
          role="group"
          aria-label="Filter notes by craft"
          className="notes-crafts flex items-center gap-1"
        >
          {CRAFT_OPTIONS.map(option => {
            const isActive = filters.craft === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                aria-label={option.label}
                onClick={() => filters.onCraftChange(option.value)}
                className={cn(
                  'focus-visible:ring-ring/50 -mb-px min-h-11 border-b-2 px-1 text-sm transition-colors focus-visible:ring-[3px] focus-visible:outline-none max-sm:min-h-11 max-sm:min-w-11 sm:px-2 pointer-coarse:min-h-11 pointer-coarse:min-w-11',
                  isActive
                    ? 'border-primary text-link font-bold'
                    : 'text-muted-foreground hover:text-foreground border-transparent'
                )}
              >
                <span aria-hidden="true" className="sm:hidden">
                  {option.compactLabel}
                </span>
                <span aria-hidden="true" className="hidden sm:inline">
                  {option.label}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <span />
      )}

      <div className="notes-actions flex items-center gap-2">
        {!filters.journal.enabled &&
          (isMobile ? (
            <>
              {filterTrigger}
              <Drawer open={open} onOpenChange={setOpen}>
                <DrawerContent className="h-[70dvh]">
                  <DrawerTitle className="sr-only">Filter notes</DrawerTitle>
                  <div className="flex min-h-0 flex-1 flex-col">
                    <header className="border-border/60 border-b px-4 pt-2 pb-3">
                      <h2 className="text-foreground text-base font-semibold">Filter notes</h2>
                    </header>
                    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                      <div className="mb-4">
                        <NotesSearch {...filters} />
                      </div>
                      <NotesFeedFilterFields
                        journal={filters.journal}
                        year={filters.year}
                        sourceKey={filters.sourceKey}
                        photosOnly={filters.photosOnly}
                        sources={filters.sources}
                        hasActiveFilters={filters.hasActiveFilters}
                        onYearChange={filters.onYearChange}
                        onSourceChange={filters.onSourceChange}
                        onPhotosOnlyChange={filters.onPhotosOnlyChange}
                        onClearFilters={() => {
                          filters.onClearFilters();
                          setOpen(false);
                        }}
                        idPrefix="mobile-notes"
                      />
                      <MonthIndex
                        groups={filters.groups}
                        onJump={key => {
                          setOpen(false);
                          filters.onJump(key);
                        }}
                      />
                    </div>
                  </div>
                </DrawerContent>
              </Drawer>
            </>
          ) : (
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>{filterTrigger}</PopoverTrigger>
              <PopoverContent align="end" className="max-h-[75dvh] w-72 overflow-y-auto">
                <NotesFeedFilterFields
                  journal={filters.journal}
                  year={filters.year}
                  sourceKey={filters.sourceKey}
                  photosOnly={filters.photosOnly}
                  sources={filters.sources}
                  hasActiveFilters={filters.hasActiveFilters}
                  onYearChange={filters.onYearChange}
                  onSourceChange={filters.onSourceChange}
                  onPhotosOnlyChange={filters.onPhotosOnlyChange}
                  onClearFilters={() => {
                    filters.onClearFilters();
                    setOpen(false);
                  }}
                  idPrefix="desktop-notes"
                />
              </PopoverContent>
            </Popover>
          ))}
        <button
          type="button"
          className="text-muted-foreground hover:text-link flex min-h-11 min-w-11 items-center justify-center gap-1 text-sm font-medium"
          onClick={filters.onGrid}
        >
          {filters.grid ? (
            <>
              <List className="size-4" />
              Feed
            </>
          ) : (
            <>
              <Grid2X2 className="size-4" />
              Grid
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export function NotesJournalFilters({ filters }: { filters: NotesFeedFilterState }) {
  const { isPhone } = useMobileDevice();
  const [expanded, setOpen] = useState<boolean>();
  const open = expanded ?? !isPhone;
  return (
    <section className="border-border border-t">
      <Button
        type="button"
        variant="ghost"
        aria-expanded={open}
        aria-controls="notes-journal-filters"
        className="min-h-11 w-full justify-start px-0 font-semibold"
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal aria-hidden />
        Filters{filters.activePopoverFilterCount ? ` (${filters.activePopoverFilterCount})` : ''}
        <ChevronDown aria-hidden className={cn('ml-auto', open && 'rotate-180')} />
      </Button>
      <div id="notes-journal-filters" hidden={!open}>
        {open && <NotesFeedFilterFields {...filters} idPrefix="notes-journal" />}
      </div>
    </section>
  );
}
