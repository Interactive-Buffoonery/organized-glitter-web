import { useMemo, useState, useDeferredValue, useEffect } from 'react';
import { X } from 'lucide-react';
import MainLayout from '@/components/layout/MainLayout';
import { AddNoteCTA } from '@/components/notes-feed/AddNoteCTA';
import { NotesFeedEmptyState } from '@/components/notes-feed/NotesFeedEmptyState';
import { NotesFeedToolbar, type NotesFeedTab } from '@/components/notes-feed/NotesFeedFilters';
import { NotesTimeline } from '@/components/notes-feed/NotesTimeline';
import { NotesFeedItem } from '@/components/notes-feed/NotesFeedItem';
import { ProjectPicker, ProjectStrip } from '@/components/notes-feed/NotesProjects';
import { MonthIndex, NotesSearch } from '@/components/notes-feed/NotesArchiveNav';
import { noteSourceKey, selectNotes } from '@/components/notes-feed/noteArchive';
import {
  groupItemsByMonth,
  getNotesMonthAnchorId,
} from '@/components/notes-feed/groupItemsByMonth';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { textLinkActionClass } from '@/components/ui/variants';
import { useNotesFeed, type NotesFeedItem as Note } from '@/hooks/queries/useNotesFeed';
import { useAppReady } from '@/hooks/useAppReady';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { queryClient } from '@/lib/queryClient';
import { observeNotesLoads } from '@/hooks/queries/notesTelemetry';
import './NotesFeedPage.css';

const stopNotesTelemetry = observeNotesLoads(queryClient);
if (import.meta.hot) import.meta.hot.dispose(stopNotesTelemetry);

const PAGE_SIZE = 30;

export default function NotesFeedPage() {
  const { user } = useAuth();
  const {
    diamond_painting: diamond,
    coloring_books: coloring,
    isLoading,
  } = useEnabledVerticals(user?.id);
  useAppReady();
  return (
    <MainLayout currentPage="Notes">
      {isLoading ? (
        <Skeleton className="mx-auto mt-8 h-64 max-w-xl" />
      ) : (
        <NotesJournal
          key={JSON.stringify([user?.id, diamond, coloring])}
          diamond={diamond}
          coloring={coloring}
        />
      )}
    </MainLayout>
  );
}

function NotesJournal({ diamond, coloring }: { diamond: boolean; coloring: boolean }) {
  const [tab, setTab] = useState<NotesFeedTab>('all');
  const craft = diamond && coloring ? tab : diamond ? 'diamond' : coloring ? 'coloring' : 'all';
  const [year, setYear] = useState('all');
  const [sourceKey, setSource] = useState('all');
  const [photosOnly, setPhotos] = useState(false);
  const [search, setSearch] = useState('');
  const term = useDeferredValue(search);
  const [grid, setGrid] = useState(false);
  const [history, setHistory] = useState<Note | null>(null);
  const [start, setStart] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [jump, setJump] = useState<string | null>(null);
  const feed = useNotesFeed(
    // Keep the selected project available to the composer even if it has no photos.
    { craft, hasImage: (photosOnly && sourceKey === 'all') || undefined },
    { enabled: diamond || coloring }
  );
  const items = useMemo(
    () => feed.archive?.data ?? feed.data?.pages.flatMap(page => page.items) ?? [],
    [feed.data, feed.archive?.data]
  );
  const projects = useMemo(() => {
    const unique = new Map<string, Note>();
    for (const note of items)
      if (!unique.has(noteSourceKey(note))) unique.set(noteSourceKey(note), note);
    return [...unique.values()];
  }, [items]);
  const sources = useMemo(
    () =>
      projects
        .map(note => ({ id: noteSourceKey(note), title: note.source.title }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [projects]
  );
  const selected = projects.find(note => noteSourceKey(note) === sourceKey);
  const matches = useMemo(
    () => selectNotes(items, { sourceKey, search: term, photosOnly: grid || photosOnly, year }),
    [items, sourceKey, term, grid, photosOnly, year]
  );
  const groups = useMemo(() => groupItemsByMonth(matches), [matches]);
  const offset = start < matches.length ? start : 0;
  const visible = useMemo(
    () => groupItemsByMonth(matches.slice(offset, offset + limit)),
    [matches, offset, limit]
  );
  const unavailable = feed.hasNextPage && !feed.archive?.data;
  const count = Number(year !== 'all') + Number(sourceKey !== 'all') + Number(photosOnly);
  const filtered = count > 0 || tab !== 'all' || !!search.trim() || grid;

  function resetWindow() {
    setStart(0);
    setLimit(PAGE_SIZE);
    setJump(null);
  }
  function clear() {
    resetWindow();
    setTab('all');
    setYear('all');
    setSource('all');
    setPhotos(false);
    setSearch('');
    setGrid(false);
  }
  function choose(id: string) {
    resetWindow();
    setSource(id);
  }
  function onSearch(value: string) {
    resetWindow();
    setSearch(value);
    if (window.scrollY > 100) window.scrollTo({ top: 0 });
  }
  function onJump(key: string) {
    const first = groups.find(group => group.key === key)?.items[0];
    if (!first) return;
    setStart(matches.indexOf(first));
    setLimit(PAGE_SIZE);
    setJump(key);
  }
  useEffect(() => {
    if (!jump) return;
    const frame = requestAnimationFrame(() => {
      const section = document.getElementById(getNotesMonthAnchorId(jump));
      section?.scrollIntoView({ block: 'start' });
      setJump(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [jump]);
  const projectProps = { projects, selected: sourceKey, onSelect: choose };
  const controls = { search, onSearch, groups, onJump };
  return (
    <div className="relative mx-auto max-w-[1280px] px-3 py-5 sm:px-6">
      <div className="mx-auto max-w-[580px]">
        <header className="flex items-center justify-between gap-2">
          <h1 className="font-handwritten text-4xl leading-tight tracking-tight sm:text-[42px]">
            Notes
          </h1>
          <div className="flex items-center gap-3 sm:gap-5">
            {projects.length > 0 && <ProjectPicker {...projectProps} />}
            <AddNoteCTA
              visibleTab={selected?.kind ?? craft}
              sourceId={selected?.source.id ?? 'all'}
              verticals={{ diamond_painting: diamond, coloring_books: coloring }}
              target={
                selected?.kind === 'diamond'
                  ? {
                      kind: 'diamond-project',
                      title: selected.source.title,
                      subtitle: 'Diamond painting',
                      thumbnailUrl: selected.source.coverUrl ?? null,
                    }
                  : undefined
              }
            />
          </div>
        </header>
        {projects.length > 0 && <ProjectStrip {...projectProps} />}
        <NotesFeedToolbar
          filters={{
            ...controls,
            grid,
            onGrid: () => {
              resetWindow();
              setGrid(!grid);
            },
            craft,
            canUseDiamond: diamond,
            canUseColoring: coloring,
            year,
            sourceId: sourceKey,
            photosOnly,
            sources,
            hasActiveFilters: filtered,
            activePopoverFilterCount: count,
            onCraftChange: value => {
              setTab(value);
              choose('all');
            },
            onYearChange: value => {
              resetWindow();
              setYear(value);
            },
            onSourceChange: choose,
            onPhotosOnlyChange: value => {
              resetWindow();
              setPhotos(value);
            },
            onClearFilters: clear,
          }}
        />
        {feed.loadArchive && (
          <ArchivePrompt
            loaded={items.length}
            total={feed.data?.pages[0]?.totalItems}
            onLoad={feed.loadArchive}
          />
        )}
        {selected && (
          <button
            type="button"
            className="text-link flex min-h-11 max-w-full items-center gap-1 text-sm font-semibold"
            onClick={() => choose('all')}
          >
            <span className="truncate">{selected.source.title}</span>
            <X className="size-4 shrink-0" />
          </button>
        )}
        {search && (
          <button
            type="button"
            className="text-link flex min-h-11 max-w-full items-center gap-1 text-sm lg:hidden"
            onClick={() => onSearch('')}
          >
            <span className="truncate">{search}</span>
            <X className="size-4 shrink-0" />
          </button>
        )}
        {feed.isLoading ? (
          <Skeleton className="mt-6 h-64" />
        ) : feed.isError ? (
          <div className="py-12 text-center">
            <h2>Notes are unavailable</h2>
            <Button type="button" variant="ghost" onClick={() => feed.refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <>
            {feed.archive?.isError && (
              <div role="alert">
                Older notes are unavailable.{' '}
                <Button type="button" variant="ghost" onClick={() => feed.archive?.refetch()}>
                  Retry
                </Button>
              </div>
            )}
            {offset > 0 && (
              <button
                type="button"
                className={textLinkActionClass}
                onClick={() => {
                  setLimit(offset + limit);
                  setStart(0);
                }}
              >
                Show newer notes
              </button>
            )}
            {visible.length ? (
              <NotesTimeline
                groups={visible}
                grid={grid}
                scoped={!!selected}
                onHistory={setHistory}
              />
            ) : (
              !unavailable && (
                <NotesFeedEmptyState
                  craft={craft}
                  hasActiveFilters={filtered}
                  onClearFilters={clear}
                />
              )
            )}
            {feed.archive?.isLoading ? (
              <p role="status" className="text-muted-foreground py-4 text-center">
                Loading older notes...
              </p>
            ) : (
              (offset + limit < matches.length || unavailable) && (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    className={textLinkActionClass}
                    disabled={feed.isFetchingNextPage}
                    onClick={() => {
                      setLimit(limit + PAGE_SIZE);
                      if (unavailable) void feed.fetchNextPage();
                    }}
                  >
                    {feed.isFetchingNextPage ? 'Loading...' : 'Load more notes'}
                  </button>
                </div>
              )
            )}
          </>
        )}
      </div>
      <aside className="notes-sidebar absolute inset-y-6 hidden lg:block">
        <div className="notes-sidebar-content sticky overflow-y-auto px-1 py-1">
          <NotesSearch {...controls} />
          <MonthIndex {...controls} />
        </div>
      </aside>
      <Dialog
        open={!!history}
        onOpenChange={open => {
          if (!open) setHistory(null);
        }}
      >
        {history && (
          <DialogContent
            aria-describedby={undefined}
            className="max-h-[85dvh] grid-rows-[auto_minmax(0,1fr)]"
          >
            <DialogTitle className="pr-5 wrap-anywhere">{history.source.title}</DialogTitle>
            <div className="overflow-y-auto">
              <ProjectHistory note={history} />
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function ArchivePrompt({
  loaded,
  total,
  onLoad,
}: {
  loaded: number;
  total?: number;
  onLoad: () => void;
}) {
  return (
    <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-2 text-sm">
      <span>
        {total && total > 0 ? `${loaded} of ${total} notes loaded` : `${loaded} notes loaded`}
      </span>
      <button type="button" className={textLinkActionClass} onClick={onLoad}>
        Load all notes
      </button>
    </div>
  );
}

function ProjectHistory({ note }: { note: Note }) {
  const query = useNotesFeed({ craft: note.kind, sourceId: note.source.id });
  const entries = query.archive?.data ?? query.data?.pages.flatMap(page => page.items) ?? [];
  return (
    <>
      {query.loadArchive && (
        <ArchivePrompt
          loaded={entries.length}
          total={query.data?.pages[0]?.totalItems}
          onLoad={query.loadArchive}
        />
      )}
      {entries.map(entry => (
        <NotesFeedItem key={entry.id} item={entry} scoped />
      ))}
      {(query.isLoading || query.archive?.isLoading) && <Skeleton className="h-40" />}
      {(query.isError || query.archive?.isError) && (
        <button
          type="button"
          className={textLinkActionClass}
          onClick={() => (query.archive?.isError ? query.archive.refetch() : query.refetch())}
        >
          Retry loading history
        </button>
      )}
    </>
  );
}
