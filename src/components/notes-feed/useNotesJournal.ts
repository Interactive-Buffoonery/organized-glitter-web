import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { NotesFeedItem as Note } from '@/hooks/queries/useNotesFeed';
import type { NotesFeedFilterState, NotesFeedTab } from './NotesFeedFilters';
import { groupItemsByMonth, getNotesMonthAnchorId } from './groupItemsByMonth';
import { noteSourceKey, selectNotes } from './noteArchive';
import { useNoteArchive } from './useNoteArchive';

const PAGE_SIZE = 30;

export function useNotesJournal(diamond: boolean, coloring: boolean) {
  const [tab, setTab] = useState<NotesFeedTab>('all');
  const craft = diamond && coloring ? tab : diamond ? 'diamond' : coloring ? 'coloring' : 'all';
  const [year, setYear] = useState('all');
  const [sourceKey, setSource] = useState('all');
  const [photosOnly, setPhotos] = useState(false);
  const [search, setSearch] = useState('');
  const term = useDeferredValue(search);
  const [grid, setGrid] = useState(false);
  const [start, setStart] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [jump, setJump] = useState<string | null>(null);
  const feed = useNoteArchive(
    // Keep the selected project available to the composer even if it has no photos.
    { craft, hasImage: (photosOnly && sourceKey === 'all') || undefined },
    { enabled: diamond || coloring }
  );
  const { items } = feed;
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
    sourceKey,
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
  };
  return {
    feed,
    filters,
    jumping: jump !== null,
    projectProps,
    selected,
    visible,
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
