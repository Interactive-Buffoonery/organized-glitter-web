import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MainLayout from '@/components/layout/MainLayout';
import { AddNoteCTA } from '@/components/notes-feed/AddNoteCTA';
import { NotesFeedEmptyState } from '@/components/notes-feed/NotesFeedEmptyState';
import {
  NotesFeedToolbar,
  type NotesFeedFilterState,
  type NotesFeedTab,
} from '@/components/notes-feed/NotesFeedFilters';
import { NotesTimeline } from '@/components/notes-feed/NotesTimeline';
import { groupItemsByMonth } from '@/components/notes-feed/groupItemsByMonth';
import type { ProgressNoteDialogTarget } from '@/components/projects/ProgressNoteDialog';
import { JournalThreadSpine } from '@/components/shared/JournalEntryRow';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { textLinkActionClass } from '@/components/ui/variants';
import { useNotesFeed } from '@/hooks/queries/useNotesFeed';
import type { NotesFeedCraftFilter } from '@/hooks/queries/queryKeys';
import { useAppReady } from '@/hooks/useAppReady';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';

interface SourceOption {
  id: string;
  title: string;
}

function resolveVisibleTab(
  requestedTab: NotesFeedTab,
  canUseDiamond: boolean,
  canUseColoring: boolean
): NotesFeedTab {
  if (canUseDiamond && canUseColoring) return requestedTab;
  if (canUseDiamond) return 'diamond';
  if (canUseColoring) return 'coloring';
  return 'all';
}

function NotesFeedSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading notes">
      <Skeleton className="mb-5 h-4 w-24" />
      <JournalThreadSpine>
        <div className="relative pb-8 pl-7 lg:grid lg:grid-cols-[96px_minmax(0,1fr)] lg:gap-7 lg:pl-0">
          <Skeleton className="mb-2 h-6 w-16 lg:mb-0" />
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Skeleton className="size-7 rounded-md" />
              <Skeleton className="h-4 w-44" />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:gap-5">
              <Skeleton className="aspect-[4/3] w-full max-w-[340px] rounded-xl sm:w-[220px]" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
              </div>
            </div>
          </div>
        </div>
        <div className="relative pl-7 lg:grid lg:grid-cols-[96px_minmax(0,1fr)] lg:gap-7 lg:pl-0">
          <Skeleton className="mb-2 h-6 w-16 lg:mb-0" />
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-5 rounded-[3px]" />
              <Skeleton className="h-4 w-36" />
            </div>
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </JournalThreadSpine>
    </div>
  );
}

export default function NotesFeedPage() {
  const { user } = useAuth();
  const {
    diamond_painting: canUseDiamond,
    coloring_books: canUseColoring,
    isLoading: verticalsLoading,
  } = useEnabledVerticals(user?.id);
  useAppReady();

  const [activeTab, setActiveTab] = useState<NotesFeedTab>('all');
  const [year, setYear] = useState('all');
  const [sourceId, setSourceId] = useState('all');
  const [photosOnly, setPhotosOnly] = useState(false);

  const visibleTab = resolveVisibleTab(activeTab, canUseDiamond, canUseColoring);
  const previousVisibleTab = useRef(visibleTab);
  const [knownSources, setKnownSources] = useState<{
    userId: string | undefined;
    byCraft: Record<NotesFeedTab, Record<string, SourceOption>>;
  }>({
    userId: user?.id,
    byCraft: { all: {}, diamond: {}, coloring: {} },
  });

  const enabledVerticals = useMemo(
    () => ({
      diamond_painting: canUseDiamond,
      coloring_books: canUseColoring,
    }),
    [canUseColoring, canUseDiamond]
  );

  const handleCraftChange = useCallback((nextTab: NotesFeedTab) => {
    setActiveTab(nextTab);
    setSourceId('all');
  }, []);

  const handleClearFilters = useCallback(() => {
    setActiveTab('all');
    setYear('all');
    setSourceId('all');
    setPhotosOnly(false);
  }, []);

  // Only vertical-access tab coercion resets the source here; user tab changes reset in handleCraftChange.
  useEffect(() => {
    if (previousVisibleTab.current !== visibleTab && sourceId !== 'all') {
      setSourceId('all');
    }
    previousVisibleTab.current = visibleTab;
  }, [sourceId, visibleTab]);

  const filters = useMemo(() => {
    const craft: NotesFeedCraftFilter =
      visibleTab === 'diamond' || visibleTab === 'coloring' ? visibleTab : 'all';
    return {
      craft,
      year: year === 'all' ? undefined : Number(year),
      sourceId: sourceId === 'all' ? undefined : sourceId,
      hasImage: photosOnly ? true : undefined,
    };
  }, [photosOnly, sourceId, visibleTab, year]);

  const notesQuery = useNotesFeed(filters, { enabled: !verticalsLoading });
  const items = useMemo(
    () => notesQuery.data?.pages.flatMap(page => page.items) ?? [],
    [notesQuery.data?.pages]
  );
  const monthGroups = useMemo(() => groupItemsByMonth(items), [items]);

  // Preserve seen projects and books for each craft tab so filtering to one source
  // does not hide the other options from the dropdown.
  useEffect(() => {
    setKnownSources(previous => {
      const base =
        previous.userId === user?.id ? previous.byCraft : { all: {}, diamond: {}, coloring: {} };
      const nextAll = { ...base.all };
      const nextDiamond = { ...base.diamond };
      const nextColoring = { ...base.coloring };
      let changed = previous.userId !== user?.id;

      for (const item of items) {
        const option = { id: item.source.id, title: item.source.title };
        if (nextAll[option.id]?.title !== option.title) {
          nextAll[option.id] = option;
          changed = true;
        }
        const craftBucket = item.kind === 'diamond' ? nextDiamond : nextColoring;
        if (craftBucket[option.id]?.title !== option.title) {
          craftBucket[option.id] = option;
          changed = true;
        }
      }

      if (!changed) return previous;
      return {
        userId: user?.id,
        byCraft: {
          all: nextAll,
          diamond: nextDiamond,
          coloring: nextColoring,
        },
      };
    });
  }, [items, user?.id]);

  const sources = useMemo(() => {
    const bucket = knownSources.userId === user?.id ? knownSources.byCraft[visibleTab] : {};
    const merged = new Map<string, SourceOption>(Object.entries(bucket));
    for (const item of items) {
      merged.set(item.source.id, { id: item.source.id, title: item.source.title });
    }
    return Array.from(merged.values()).sort((a, b) => a.title.localeCompare(b.title));
  }, [items, knownSources, user?.id, visibleTab]);

  const directComposerTarget = useMemo<ProgressNoteDialogTarget | undefined>(() => {
    if (visibleTab !== 'diamond' || sourceId === 'all') return undefined;

    const selectedSource = sources.find(source => source.id === sourceId);
    if (!selectedSource) return undefined;

    return {
      kind: 'diamond-project',
      title: selectedSource.title,
      subtitle: 'Diamond painting',
      thumbnailUrl: null,
    };
  }, [sourceId, sources, visibleTab]);

  const showCraftFilter = canUseDiamond && canUseColoring;
  const activePopoverFilterCount =
    (year !== 'all' ? 1 : 0) + (sourceId !== 'all' ? 1 : 0) + (photosOnly ? 1 : 0);
  const hasActiveFilters =
    activePopoverFilterCount > 0 || (showCraftFilter && visibleTab !== 'all');

  const filterState: NotesFeedFilterState = {
    craft: visibleTab,
    canUseDiamond,
    canUseColoring,
    year,
    sourceId,
    photosOnly,
    sources,
    hasActiveFilters,
    activePopoverFilterCount,
    onCraftChange: handleCraftChange,
    onYearChange: setYear,
    onSourceChange: setSourceId,
    onPhotosOnlyChange: setPhotosOnly,
    onClearFilters: handleClearFilters,
  };

  return (
    <MainLayout currentPage="Notes">
      <div className="container mx-auto px-4 py-6">
        <div className="max-w-[760px]">
          <header className="mb-4 flex items-center justify-between gap-4">
            <h1 className="font-handwritten text-3xl leading-tight tracking-tight md:text-4xl">
              Notes
            </h1>
            <AddNoteCTA
              visibleTab={visibleTab}
              sourceId={sourceId}
              verticals={enabledVerticals}
              target={directComposerTarget}
            />
          </header>

          <NotesFeedToolbar filters={filterState} />

          {verticalsLoading || notesQuery.isLoading ? (
            <NotesFeedSkeleton />
          ) : notesQuery.isError ? (
            <div className="space-y-3 py-12 text-center">
              <h2 className="text-foreground text-base font-semibold">Notes are unavailable</h2>
              <p className="text-muted-foreground text-sm">Try again in a moment.</p>
              <Button type="button" variant="ghost" onClick={() => notesQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <NotesFeedEmptyState
              craft={visibleTab}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={handleClearFilters}
            />
          ) : (
            <>
              <NotesTimeline groups={monthGroups} activeCraft={visibleTab} />
              {notesQuery.hasNextPage ? (
                <div className="mt-10 flex justify-center">
                  <button
                    type="button"
                    onClick={() => notesQuery.fetchNextPage()}
                    disabled={notesQuery.isFetchingNextPage}
                    className={textLinkActionClass}
                  >
                    {notesQuery.isFetchingNextPage ? 'Loading...' : 'Load more notes'}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </MainLayout>
  );
}
