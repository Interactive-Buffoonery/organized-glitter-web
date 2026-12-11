import { useState } from 'react';
import { Grid2X2, List, SlidersHorizontal } from 'lucide-react';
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
import type { NotesFeedItem } from '@/hooks/queries/useNotesFeed';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { MonthIndex, NotesSearch, type ArchiveControls } from './NotesArchiveNav';

export type NotesFeedTab = 'all' | 'diamond' | 'coloring';

export interface NotesFeedFilterState extends ArchiveControls {
  grid: boolean;
  onGrid: () => void;
  craft: NotesFeedTab;
  canUseDiamond: boolean;
  canUseColoring: boolean;
  year: string;
  sourceId: string;
  photosOnly: boolean;
  sources: Array<Pick<NotesFeedItem['source'], 'id' | 'title'>>;
  hasActiveFilters: boolean;
  activePopoverFilterCount: number;
  onCraftChange: (craft: NotesFeedTab) => void;
  onYearChange: (year: string) => void;
  onSourceChange: (sourceId: string) => void;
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
  sourceId,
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
  | 'sourceId'
  | 'photosOnly'
  | 'sources'
  | 'hasActiveFilters'
  | 'onYearChange'
  | 'onSourceChange'
  | 'onPhotosOnlyChange'
  | 'onClearFilters'
> & { idPrefix: string }) {
  const photosCheckboxId = `${idPrefix}-photos-only`;

  return (
    <div className="space-y-3">
      <Select value={year} onValueChange={onYearChange}>
        <SelectTrigger aria-label="Filter notes by year">
          <SelectValue placeholder="Year" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All years</SelectItem>
          {YEARS.map(option => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={sourceId} onValueChange={onSourceChange}>
        <SelectTrigger aria-label="Filter notes by project or book">
          <SelectValue placeholder="Project or book" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All projects and books</SelectItem>
          {sources.map(source => (
            <SelectItem key={source.id} value={source.id}>
              {source.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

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

      {hasActiveFilters ? (
        <button type="button" onClick={onClearFilters} className={textLinkActionClass}>
          Clear filters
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
        'gap-1 px-1 max-[365px]:text-xs max-sm:min-h-11 pointer-coarse:min-h-11 max-[365px]:[&_svg]:hidden',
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
          className="flex items-center gap-1 max-[365px]:gap-0"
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
                  'focus-visible:ring-ring/50 -mb-px min-h-11 border-b-2 px-1 text-sm transition-colors focus-visible:ring-[3px] focus-visible:outline-none max-[365px]:text-[13px] max-sm:min-h-11 max-sm:min-w-11 sm:px-2 pointer-coarse:min-h-11 pointer-coarse:min-w-11',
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

      <div className="flex items-center gap-2 max-[365px]:gap-0">
        {isMobile ? (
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
                      year={filters.year}
                      sourceId={filters.sourceId}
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
                year={filters.year}
                sourceId={filters.sourceId}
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
        )}
        <button
          type="button"
          className="text-muted-foreground hover:text-link flex min-h-11 min-w-11 items-center justify-center gap-1 text-sm font-medium max-[365px]:text-xs max-[365px]:[&_svg]:hidden"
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
