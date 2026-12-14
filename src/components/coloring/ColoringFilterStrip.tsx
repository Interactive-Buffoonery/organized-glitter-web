import { useLibraryPanel } from '@/components/shared/CompactLibrary';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { usePostHog } from '@posthog/react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { GlassPanel } from '@/components/ui/glass-panel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ColoringSortControl } from './ColoringSortControl';
import { Checkbox } from '@/components/ui/checkbox';
import TagMultiSelectFilter from '@/components/dashboard/TagMultiSelectFilter';
import LibraryViewToggle from '@/components/shared/LibraryViewToggle';
import { cn } from '@/lib/utils';
import { AnalyticsEvent } from '@/services/analytics-events';
import { getSearchAnalyticsProperties } from '@/services/coloring-analytics';
import {
  getColoringFilterPanelCount,
  useColoringFilterHelpers,
  useColoringFilters,
} from '@/contexts/ColoringFilterContext';
import { SectionHeading } from '@/components/shared/Section';

interface ColoringFilterPanelProps {
  /**
   * Skip the outer glass-card frame and the "Filters" heading. Used when
   * the panel is embedded inside a drawer that already supplies its own
   * frame and title.
   */
  hideHeader?: boolean;
  hideResetButton?: boolean;
}

function FilterSection({
  label,
  isFirst = false,
  children,
}: {
  label: string;
  isFirst?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cn('space-y-4', !isFirst && 'border-border/60 border-t pt-6')}>
      {label && <h3 className="text-foreground text-sm font-semibold">{label}</h3>}
      {children}
    </section>
  );
}

export function ColoringFilterPanel({
  hideHeader = false,
  hideResetButton = false,
}: ColoringFilterPanelProps = {}) {
  const posthog = usePostHog();
  const { filters, publishers, illustrators, tags, viewType, setViewType, activeFilterCount } =
    useColoringFilters();
  const {
    updatePublishers,
    updateIllustrators,
    updateTags,
    updateMysteryOnly,
    updateIncludeArchived,
    updateIncludeDestashed,
    clearPanelFilters,
  } = useColoringFilterHelpers();

  const publisherOptions = useMemo(
    () => publishers.map(p => ({ label: p.name, value: p.id })),
    [publishers]
  );
  const illustratorOptions = useMemo(
    () => illustrators.map(illustrator => ({ label: illustrator.name, value: illustrator.id })),
    [illustrators]
  );
  const tagOptions = useMemo(() => tags.map(tag => ({ label: tag.name, value: tag.id })), [tags]);

  const captureFilterChange = useCallback(
    (filterName: string, valueCount?: number) => {
      posthog.capture(AnalyticsEvent.COLORING_BOOKS_FILTER_CHANGED, {
        craft: 'coloring',
        surface: 'coloring_books',
        filter_name: filterName,
        value_count: valueCount,
        active_filter_count: activeFilterCount,
      });
    },
    [activeFilterCount, posthog]
  );
  const panelCount = getColoringFilterPanelCount(filters);
  const handleClearActiveFilters = useCallback(() => {
    posthog.capture(AnalyticsEvent.COLORING_BOOKS_FILTERS_CLEARED, {
      craft: 'coloring',
      surface: 'coloring_books',
      active_filter_count: panelCount,
    });
    clearPanelFilters();
  }, [panelCount, clearPanelFilters, posthog]);
  const handleViewChange = useCallback(
    (nextView: typeof viewType) => {
      setViewType(nextView);
      posthog.capture(AnalyticsEvent.COLORING_BOOKS_VIEW_TOGGLED, {
        craft: 'coloring',
        surface: 'coloring_books',
        to: nextView,
      });
    },
    [posthog, setViewType]
  );

  const content = (
    <>
      {!hideHeader && (
        <div className="flex items-center gap-3">
          <SectionHeading>Filters</SectionHeading>
          {panelCount > 0 && (
            <Badge variant="secondary">
              {panelCount}
              <span className="sr-only"> active</span>
            </Badge>
          )}
        </div>
      )}

      <div className="space-y-6">
        <FilterSection label="" isFirst>
          <TagMultiSelectFilter
            label="Publisher"
            options={publisherOptions}
            selectedValues={filters.selectedPublishers}
            onChange={selected => {
              updatePublishers(selected);
              captureFilterChange('publisher', selected.length);
            }}
            placeholder="All publishers"
            itemLabel={{ singular: 'publisher', plural: 'publishers' }}
          />

          <TagMultiSelectFilter
            label="Illustrator"
            options={illustratorOptions}
            selectedValues={filters.selectedIllustrators}
            onChange={selected => {
              updateIllustrators(selected);
              captureFilterChange('illustrator', selected.length);
            }}
            placeholder="All illustrators"
            itemLabel={{ singular: 'illustrator', plural: 'illustrators' }}
          />

          <TagMultiSelectFilter
            label="Tags"
            options={tagOptions}
            selectedValues={filters.selectedTags}
            onChange={selected => {
              updateTags(selected);
              captureFilterChange('tag', selected.length);
            }}
            placeholder="All tags"
            itemLabel={{ singular: 'tag', plural: 'tags' }}
          />
        </FilterSection>

        <FilterSection label="Include in results">
          <div className="flex flex-row-reverse items-center justify-end gap-3">
            <Label htmlFor="coloring-mystery-toggle" className="text-sm font-normal">
              Mystery books only
            </Label>
            <Checkbox
              className="rounded-full"
              id="coloring-mystery-toggle"
              checked={filters.mysteryOnly}
              onCheckedChange={checked => {
                updateMysteryOnly(Boolean(checked));
                captureFilterChange('mystery_only', checked ? 1 : 0);
              }}
            />
          </div>

          <div className="flex flex-row-reverse items-center justify-end gap-3">
            <Label htmlFor="coloring-include-archived" className="text-sm font-normal">
              Archived books
            </Label>
            <Checkbox
              className="rounded-full"
              id="coloring-include-archived"
              checked={filters.includeArchived}
              disabled={filters.selectedStatuses.length > 0}
              onCheckedChange={checked => {
                updateIncludeArchived(Boolean(checked));
                captureFilterChange('include_archived', checked ? 1 : 0);
              }}
            />
          </div>
          <div className="flex flex-row-reverse items-center justify-end gap-3">
            <Label htmlFor="coloring-include-destashed" className="text-sm font-normal">
              Destashed books
            </Label>
            <Checkbox
              className="rounded-full"
              id="coloring-include-destashed"
              checked={filters.includeDestashed}
              disabled={filters.selectedStatuses.length > 0}
              onCheckedChange={checked => {
                updateIncludeDestashed(Boolean(checked));
                captureFilterChange('include_destashed', checked ? 1 : 0);
              }}
            />
          </div>
        </FilterSection>

        {!hideHeader && (
          <FilterSection label="View">
            <LibraryViewToggle activeView={viewType} onViewChange={handleViewChange} />
          </FilterSection>
        )}

        {!hideResetButton && panelCount > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={handleClearActiveFilters}
            className="w-full"
            data-testid="coloring-reset-filters"
          >
            Reset all filters
          </Button>
        )}
      </div>
    </>
  );

  if (hideHeader) {
    return <div className="space-y-5">{content}</div>;
  }

  return (
    <GlassPanel
      className="space-y-5 p-4 md:sticky md:top-20 md:p-6"
      role="region"
      aria-label="Coloring filters"
    >
      {content}
    </GlassPanel>
  );
}

interface ColoringControlsRowProps {
  /**
   * When true, render a glass "Filters" trigger button alongside the search
   * + sort controls. Use on viewports where the sidebar is collapsed.
   */
  showFilterTrigger?: boolean;
}

export function ColoringControlsRow({ showFilterTrigger = false }: ColoringControlsRowProps = {}) {
  const posthog = usePostHog();
  const { filters, activeFilterCount, markUserInteraction } = useColoringFilters();
  const { updateSearch, updateSort } = useColoringFilterHelpers();
  const [localSearch, setLocalSearch] = useState(filters.searchTerm);
  const lastCommittedSearch = useRef(filters.searchTerm.trim());

  // Stay in sync if filters reset from elsewhere (e.g. URL hydration, panel reset).
  useEffect(() => {
    setLocalSearch(filters.searchTerm);
    lastCommittedSearch.current = filters.searchTerm.trim();
  }, [filters.searchTerm]);

  const commitSearch = useCallback(
    (term: string) => {
      updateSearch(term);
      const normalized = term.trim();
      if (normalized === lastCommittedSearch.current) return;
      lastCommittedSearch.current = normalized;
      if (!normalized) return;
      posthog.capture(
        AnalyticsEvent.COLORING_BOOKS_SEARCH_PERFORMED,
        getSearchAnalyticsProperties(normalized, {
          craft: 'coloring',
          surface: 'coloring_books',
          active_filter_count: activeFilterCount,
          had_filters: activeFilterCount > 0,
        })
      );
    },
    [activeFilterCount, posthog, updateSearch]
  );

  useEffect(() => {
    if (localSearch === filters.searchTerm) return;
    const timeout = window.setTimeout(() => commitSearch(localSearch), 350);
    return () => window.clearTimeout(timeout);
  }, [filters.searchTerm, localSearch, commitSearch]);

  const handleSearchSubmit = useCallback(
    (e: { preventDefault: () => void }) => {
      e.preventDefault();
      commitSearch(localSearch);
    },
    [commitSearch, localSearch]
  );

  return (
    <div className="flex items-center gap-2 lg:flex-wrap lg:gap-3">
      <form
        onSubmit={handleSearchSubmit}
        className="min-w-0 flex-1 lg:max-w-md lg:min-w-[14rem]"
        role="search"
      >
        <div className="relative">
          <Search
            className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2 max-[360px]:hidden"
            aria-hidden
          />
          <Input
            id="coloring-search"
            type="search"
            value={localSearch}
            onChange={e => {
              markUserInteraction();
              setLocalSearch(e.target.value);
            }}
            onBlur={() => commitSearch(localSearch)}
            placeholder={showFilterTrigger ? 'Search titles' : 'Search title or author'}
            className="pl-9 max-[360px]:pl-2 pointer-coarse:min-h-11"
            aria-label="Search coloring books"
          />
        </div>
      </form>

      {showFilterTrigger && <ColoringFilterSheetTrigger />}
      <ColoringSortControl
        field={filters.sortField}
        direction={filters.sortDirection}
        onChange={(field, direction) => {
          updateSort(field, direction);
          posthog.capture(AnalyticsEvent.COLORING_BOOKS_SORT_CHANGED, {
            craft: 'coloring',
            surface: 'coloring_books',
            sort_field: field,
            sort_direction: direction,
          });
        }}
      />
    </div>
  );
}

function ColoringFilterSheetTrigger() {
  const posthog = usePostHog();
  const { filters } = useColoringFilters();
  const panelCount = getColoringFilterPanelCount(filters);
  const { clearPanelFilters } = useColoringFilterHelpers();
  const panel = useLibraryPanel('filters');
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const descriptionId = useId();

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={cn(
          'relative min-h-11 shrink-0 px-2 max-[360px]:text-xs',
          panelCount > 0 && 'border-primary text-primary'
        )}
        onClick={() => {
          posthog.capture(AnalyticsEvent.COLORING_BOOKS_FILTER_DRAWER_OPENED, {
            craft: 'coloring',
            surface: 'coloring_books',
            active_filter_count: panelCount,
          });
          setOpen(true);
        }}
        aria-label={panelCount === 0 ? 'Open filters' : undefined}
      >
        <span>Filters</span>
        {panelCount > 0 && (
          <>
            <span className="bg-primary text-primary-foreground absolute -top-1 -right-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[10px] leading-none font-bold">
              {panelCount}
            </span>
            <span className="sr-only">active</span>
          </>
        )}
      </Button>

      <Drawer direction={panel.direction} open={open} onOpenChange={setOpen}>
        <DrawerContent
          className={panel.className}
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
        >
          <DrawerTitle className="sr-only">Filters</DrawerTitle>
          <DrawerDescription className="sr-only">
            Narrow your coloring books by publisher, illustrator, tags, and details.
          </DrawerDescription>
          <div className="flex min-h-0 flex-1 flex-col">
            <header className="flex items-start justify-between px-4 pt-2 pb-3">
              <div>
                <h2 id={titleId} className="text-lg font-semibold">
                  Filters
                </h2>
                <p id={descriptionId} className="text-muted-foreground mt-0.5 text-xs">
                  {panelCount === 0 ? 'No filters active' : `${panelCount} active`}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-touch"
                className="shrink-0"
                onClick={() => setOpen(false)}
                aria-label="Close filters"
              >
                <X className="size-5" />
              </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
              <ColoringFilterPanel hideHeader hideResetButton />
            </div>
            <footer className="bg-background flex items-center justify-end gap-3 border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  posthog.capture(AnalyticsEvent.COLORING_BOOKS_FILTERS_CLEARED, {
                    craft: 'coloring',
                    surface: 'coloring_books',
                    active_filter_count: panelCount,
                  });
                  clearPanelFilters();
                }}
                disabled={panelCount === 0}
              >
                Reset
              </Button>
              <Button type="button" variant="glass" size="sm" onClick={() => setOpen(false)}>
                Close filters
              </Button>
            </footer>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
