import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, X } from 'lucide-react';
import MainLayout from '@/components/layout/MainLayout';
import { AddNoteCTA } from '@/components/notes-feed/AddNoteCTA';
import { NotesFeedEmptyState } from '@/components/notes-feed/NotesFeedEmptyState';
import { NotesFeedToolbar, NotesJournalFilters } from '@/components/notes-feed/NotesFeedFilters';
import { NotesTimeline } from '@/components/notes-feed/NotesTimeline';
import { ArchivePrompt, NotesHistory } from '@/components/notes-feed/NotesHistory';
import { useNotesJournal } from '@/components/notes-feed/useNotesJournal';
import { ProjectPicker, ProjectStrip } from '@/components/notes-feed/NotesProjects';
import { MonthIndex, NotesSearch, NotesSidebar } from '@/components/notes-feed/NotesArchiveNav';
import { NotesJournalDates } from '@/components/notes-feed/NotesJournalDates';
import { CollectionFilter } from '@/features/collections/CollectionFilter';
import { useCollectionScope } from '@/hooks/queries/useCollectionScope';
import { collectionsEnabled } from '@/features/collections/flags';
import { readJournalUrl } from '@/components/notes-feed/notesJournalUrl';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { textLinkActionClass } from '@/components/ui/variants';
import type { NotesFeedItem as Note } from '@/hooks/queries/useNotesFeed';
import { useAppReady } from '@/hooks/useAppReady';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { queryClient } from '@/lib/queryClient';
import { observeNotesLoads } from '@/hooks/queries/notesTelemetry';
import './NotesFeedPage.css';

const stopNotesTelemetry = observeNotesLoads(queryClient);
if (import.meta.hot) import.meta.hot.dispose(stopNotesTelemetry);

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
      ) : collectionsEnabled() ? (
        <ScopedNotesJournal
          key={JSON.stringify([user?.id, diamond, coloring])}
          diamond={diamond}
          coloring={coloring}
        />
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

type JournalCrafts = { diamond: boolean; coloring: boolean };

function ScopedNotesJournal(props: JournalCrafts) {
  const [params] = useSearchParams();
  const lookup = useCollectionScope(readJournalUrl(params).collections);
  return <NotesJournal {...props} collectionLookup={lookup} />;
}

function NotesJournal({
  diamond,
  coloring,
  collectionLookup,
}: JournalCrafts & { collectionLookup?: ReturnType<typeof useCollectionScope> }) {
  const navigate = useNavigate();
  const [savedOutsideDates, setSavedOutsideDates] = useState(false);
  const [history, setHistory] = useState<{ note: Note; scopeKey: string } | null>(null);
  const {
    feed,
    filters,
    queryScope,
    canRead,
    scopeKey,
    hasStatusExclusions,
    showAllStatuses,
    showAllDates,
    jumping,
    projectProps,
    selected,
    visible,
    matchCount,
    unavailable,
    showNewer,
    loadMore,
  } = useNotesJournal(diamond, coloring, collectionLookup);
  const { search, grid, craft, onSearch, onClearFilters, hasActiveFilters, journal } = filters;
  if (history && history.scopeKey !== scopeKey) setHistory(null);
  const emptySelection = journal.collections?.length === 0;
  const total = feed.data?.pages[0]?.totalItems;
  const locallyFiltered =
    !!search.trim() || !!selected || ((grid || filters.photosOnly) && !queryScope.hasImage);
  const tally = locallyFiltered ? matchCount : total;
  const itemLabel = grid ? 'photo' : 'note';
  const count =
    canRead && !feed.isLoading && !feed.isError && tally !== undefined
      ? `${tally} ${itemLabel}${tally === 1 ? '' : 's'}${locallyFiltered && unavailable ? ' in loaded notes' : ''}`
      : emptySelection
        ? `0 ${itemLabel}s`
        : undefined;
  const showStatusRecovery =
    journal.enabled && !journal.datesForQuery && hasStatusExclusions && !unavailable;
  return (
    <div
      className={cn(
        'relative mx-auto px-3 py-5 sm:px-6',
        journal.enabled ? 'max-w-[820px]' : 'max-w-[1280px] lg:grid lg:grid-cols-1 lg:px-0'
      )}
    >
      <div
        className={cn(
          'mx-auto w-full',
          !journal.enabled && 'col-start-1 row-start-1 max-w-[580px]'
        )}
      >
        {journal.origin && (
          <Link
            to={journal.origin}
            className="text-link inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold"
            onClick={event => {
              if (
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              )
                return;
              if (window.history.state?.idx > 0) {
                event.preventDefault();
                void navigate(-1);
              }
            }}
          >
            <ArrowLeft aria-hidden className="size-4" />
            Back to collection
          </Link>
        )}
        <header className="flex items-center justify-between gap-2">
          <h1 className="font-handwritten text-4xl leading-tight tracking-tight sm:text-[42px]">
            Notes
          </h1>
          <div className="flex items-center gap-3 sm:gap-5">
            {!journal.enabled && projectProps.projects.length > 0 && (
              <ProjectPicker {...projectProps} />
            )}
            <AddNoteCTA
              key={
                journal.enabled
                  ? JSON.stringify([journal.collections, craft, journal.ready])
                  : 'library'
              }
              selected={selected}
              disabled={journal.error || (journal.enabled && !canRead)}
              collectionIds={journal.collections}
              validateScope={journal.validate}
              dates={journal.datesForQuery}
              onSavedOutsideDates={() => setSavedOutsideDates(true)}
              enforceVisibility={journal.enabled}
              verticals={{
                diamond_painting: diamond && (!journal.enabled || craft !== 'coloring'),
                coloring_books: coloring && (!journal.enabled || craft !== 'diamond'),
              }}
            />
          </div>
        </header>
        {!journal.enabled && projectProps.projects.length > 0 && <ProjectStrip {...projectProps} />}
        <NotesFeedToolbar filters={filters} />
        <div
          className={cn(
            journal.enabled &&
              'grid gap-4 pt-3 min-[645px]:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] min-[645px]:gap-7'
          )}
        >
          {journal.enabled && (
            <div className="min-w-0 space-y-3 min-[645px]:sticky min-[645px]:top-[calc(var(--site-header-total-height,76px)+1rem)] min-[645px]:self-start">
              <NotesJournalDates journal={journal} />
              <CollectionFilter
                value={journal.collections}
                onChange={journal.setCollections}
                summary={count}
              />
              <NotesJournalFilters filters={filters} />
              <div className="hidden min-[645px]:block">
                <MonthIndex {...filters} />
              </div>
            </div>
          )}
          <div className="min-w-0">
            {journal.enabled && (
              <div className="space-y-2 pb-1">
                <NotesSearch {...filters} />
                <div className="flex flex-wrap items-center gap-x-2 empty:hidden">
                  {count &&
                    !emptySelection &&
                    (tally !== 0 || unavailable) &&
                    (locallyFiltered || !feed.loadArchive) && (
                      <p className="text-muted-foreground text-sm" role="status">
                        {count}
                      </p>
                    )}
                  {filters.groups.length > 0 && (
                    <select
                      aria-label="Jump to month"
                      className="focus-visible:ring-ring ml-auto min-h-11 max-w-full bg-transparent text-sm font-semibold focus-visible:ring-2 min-[645px]:hidden"
                      value=""
                      onChange={event => filters.onJump(event.target.value)}
                    >
                      <option value="" disabled>
                        Jump to month
                      </option>
                      {filters.groups.map(({ key, label }) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            )}
            {savedOutsideDates && journal.datesForQuery && (
              <div role="status" className="flex flex-wrap items-center gap-x-2 text-sm">
                <span>Note saved outside these dates.</span>
                <Button
                  type="button"
                  variant="link"
                  onClick={() => {
                    setSavedOutsideDates(false);
                    showAllDates();
                  }}
                >
                  All dates
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Dismiss save message"
                  onClick={() => setSavedOutsideDates(false)}
                >
                  <X aria-hidden />
                </Button>
              </div>
            )}
            {canRead && <ArchivePrompt feed={feed} />}
            {selected && (
              <button
                type="button"
                className="text-link flex min-h-11 max-w-full items-center gap-1 text-sm font-semibold"
                onClick={() => projectProps.onSelect('all')}
              >
                <span className="truncate">{selected.source.title}</span>
                <X className="size-4 shrink-0" />
              </button>
            )}
            {!journal.enabled && search && (
              <button
                type="button"
                className="text-link flex min-h-11 max-w-full items-center gap-1 text-sm lg:hidden"
                onClick={() => onSearch('')}
              >
                <span className="truncate">{search}</span>
                <X className="size-4 shrink-0" />
              </button>
            )}
            {journal.error ? (
              <div className="space-y-2 py-12 text-center" role="alert">
                <h2>Collection unavailable</h2>
                {journal.validate && (
                  <Button type="button" variant="ghost" onClick={() => void journal.validate?.()}>
                    Retry
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={journal.enabled ? () => journal.setCollections([]) : journal.clear}
                >
                  Remove selection
                </Button>
                <Link
                  to={journal.enabled ? '/collections' : '/dashboard'}
                  className={textLinkActionClass}
                >
                  {journal.enabled ? 'Back to collections' : 'Back to library'}
                </Link>
              </div>
            ) : !journal.ready || feed.isLoading ? (
              <Skeleton className="mt-6 h-64" />
            ) : emptySelection ? (
              <div className="space-y-2 py-12 text-center">
                <p>Choose collections to see their notes.</p>
                <Button type="button" variant="link" onClick={() => journal.setCollections(null)}>
                  Entire Library
                </Button>
              </div>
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
                {showNewer && (
                  <button type="button" className={textLinkActionClass} onClick={showNewer}>
                    Show newer notes
                  </button>
                )}
                {visible.length ? (
                  <NotesTimeline
                    key={scopeKey}
                    groups={visible}
                    grid={grid}
                    scoped={!!selected}
                    onHistory={note => setHistory({ note, scopeKey })}
                  />
                ) : showStatusRecovery ? (
                  <div className="space-y-2 py-12 text-center">
                    <p>No {grid ? 'photos' : 'notes'} match these filters.</p>
                    <Button type="button" variant="link" onClick={showAllStatuses}>
                      Show archived and destashed
                    </Button>
                  </div>
                ) : (
                  !unavailable && (
                    <NotesFeedEmptyState
                      dates={journal.datesForQuery}
                      showAllDates={showAllDates}
                      showTextNotes={
                        grid || filters.photosOnly
                          ? () => {
                              if (grid) filters.onGrid();
                              filters.onPhotosOnlyChange(false);
                            }
                          : undefined
                      }
                      craft={craft}
                      collectionOnly={filters.collectionOnly}
                      hasActiveFilters={hasActiveFilters}
                      onClearFilters={onClearFilters}
                    />
                  )
                )}
                {feed.archive?.isLoading ? (
                  <p role="status" className="text-muted-foreground py-4 text-center">
                    Loading older notes...
                  </p>
                ) : (
                  loadMore && (
                    <div className="mt-8 flex justify-center">
                      <button
                        type="button"
                        className={textLinkActionClass}
                        disabled={feed.isFetchingNextPage}
                        onClick={loadMore}
                      >
                        {feed.isFetchingNextPage ? 'Loading...' : 'Load more notes'}
                      </button>
                    </div>
                  )
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {!journal.enabled && <NotesSidebar {...filters} jumping={jumping} />}
      <NotesHistory
        history={canRead && history?.scopeKey === scopeKey ? history.note : null}
        onClose={() => setHistory(null)}
        scope={journal.enabled ? queryScope : undefined}
        validateScope={journal.validate}
      />
    </div>
  );
}
