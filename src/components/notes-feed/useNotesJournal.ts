import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { NotesFeedItem as Note } from '@/hooks/queries/useNotesFeed';
import type { NotesFeedFilterState, NotesFeedTab } from './NotesFeedFilters';
import { groupItemsByMonth, getNotesMonthAnchorId } from './groupItemsByMonth';
import { noteSourceKey, selectNotes } from './noteArchive';
import { useNoteArchive } from './useNoteArchive';
import { useNotesJournalUrl } from './useNotesJournalUrl';
import type { NotesFeedFilters } from '@/hooks/queries/useNotesFeed';

const PAGE_SIZE = 30;
const EMPTY_NOTES: Note[] = [];

export function useNotesJournal(
  diamond: boolean,
  coloring: boolean,
  collectionLookup?: Parameters<typeof useNotesJournalUrl>[0]
) {
  const [tab, setTab] = useState<NotesFeedTab>('all');
  const craft = diamond && coloring ? tab : diamond ? 'diamond' : coloring ? 'coloring' : 'all';
  const [localYear, setLocalYear] = useState('all');
  const journal = useNotesJournalUrl(collectionLookup);
  const year = journal.enabled ? journal.year : localYear;
  const [sourceKey, setSource] = useState('all');
  const [photosOnly, setPhotos] = useState(false);
  const [search, setSearch] = useState('');
  const term = useDeferredValue(search);
  const [grid, setGrid] = useState(false);
  const [start, setStart] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [jump, setJump] = useState<string | null>(null);
  const queryScope: NotesFeedFilters = {
    craft,
    // Keep the selected project available to the composer even if it has no photos.
    hasImage: ((photosOnly || (journal.enabled && grid)) && sourceKey === 'all') || undefined,
    ...(journal.enabled
      ? {
          collectionIds: journal.collections,
          dates: journal.datesForQuery,
          includeArchived: journal.includeArchived,
          includeDestashed: journal.includeDestashed,
        }
      : {}),
  };
  const canRead = (diamond || coloring) && journal.ready && journal.collections?.length !== 0;
  const feed = useNoteArchive(queryScope, {
    enabled: canRead,
    ...(journal.validate ? { validateScope: journal.validate } : {}),
  });
  const scopeKey = JSON.stringify(queryScope);
  const pages = feed.data?.pages.length ?? 0;
  const [windowState, setWindowState] = useState({ scopeKey, pages });
  if (windowState.scopeKey !== scopeKey || windowState.pages !== pages) {
    setWindowState({ scopeKey, pages });
  }
  if (windowState.scopeKey !== scopeKey || pages < windowState.pages) {
    setStart(0);
    setLimit(PAGE_SIZE);
    setJump(null);
  }
  const items = canRead ? feed.items : EMPTY_NOTES;
  const projects = useMemo(() => {
    const unique = new Map<string, Note>();
    for (const note of items)
      if (!unique.has(noteSourceKey(note))) unique.set(noteSourceKey(note), note);
    return [...unique.values()];
  }, [items]);
  const sources = useMemo(
    () =>
      projects
        .map(note => ({ key: noteSourceKey(note), title: note.source.title }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [projects]
  );
  const selected = projects.find(note => noteSourceKey(note) === sourceKey);
  if (
    sourceKey !== 'all' &&
    !selected &&
    journal.enabled &&
    (journal.collections?.length === 0 ||
      (feed.isSuccess && !feed.isFetching && (!feed.hasNextPage || feed.archive?.data)))
  )
    setSource('all');

  const displayYear = journal.enabled ? 'all' : year;
  const matches = useMemo(
    () =>
      selectNotes(items, {
        sourceKey,
        search: term,
        photosOnly: grid || photosOnly,
        year: displayYear,
      }),
    [items, sourceKey, term, grid, photosOnly, displayYear]
  );
  const groups = useMemo(() => groupItemsByMonth(matches), [matches]);
  const offset = start < matches.length ? start : 0;
  const visible = useMemo(
    () => groupItemsByMonth(matches.slice(offset, offset + limit)),
    [matches, offset, limit]
  );
  const unavailable = canRead && feed.hasNextPage && !feed.archive?.data;
  const count =
    Number(year !== 'all') +
    Number(sourceKey !== 'all') +
    Number(photosOnly) +
    Number(!journal.includeArchived) +
    Number(!journal.includeDestashed);
  const otherFilters = count > 0 || tab !== 'all' || !!search.trim() || grid || !!journal.dates;
  const filtered = otherFilters || journal.collections !== null;
  const hasStatusExclusions = !journal.includeArchived || !journal.includeDestashed;

  function resetWindow() {
    setStart(0);
    setLimit(PAGE_SIZE);
    setJump(null);
  }
  function clear() {
    resetWindow();
    setTab('all');
    if (journal.enabled) journal.clear();
    else setLocalYear('all');
    setSource('all');
    setPhotos(false);
    setSearch('');
    setGrid(false);
  }
  function choose(key: string) {
    resetWindow();
    setSource(key);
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
  const filters: NotesFeedFilterState = {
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
    journal,
    sourceKey,
    photosOnly,
    sources,
    hasActiveFilters: filtered,
    collectionOnly: journal.collections?.length === 1 && !otherFilters && items.length === 0,
    activePopoverFilterCount: count,
    onCraftChange: value => {
      setTab(value);
      choose('all');
    },
    onYearChange: value => {
      resetWindow();
      if (journal.enabled) journal.set({ year: value, dates: null, suggest: null });
      else setLocalYear(value);
    },
    onSourceChange: choose,
    onPhotosOnlyChange: value => {
      resetWindow();
      setPhotos(value);
    },
    onClearFilters: clear,
  };
  return {
    feed,
    filters,
    queryScope,
    canRead,
    scopeKey,
    hasStatusExclusions,
    showAllStatuses: () => journal.set({ includeArchived: true, includeDestashed: true }),
    showAllDates: () => journal.set({ dates: null, year: 'all', suggest: null }),
    jumping: jump !== null,
    projectProps,
    selected,
    visible,
    matchCount: matches.length,
    unavailable,
    showNewer:
      offset > 0
        ? () => {
            setLimit(offset + limit);
            setStart(0);
          }
        : undefined,
    loadMore:
      offset + limit < matches.length || unavailable
        ? () => {
            setLimit(limit + PAGE_SIZE);
            if (unavailable) void feed.fetchNextPage();
          }
        : undefined,
  };
}
