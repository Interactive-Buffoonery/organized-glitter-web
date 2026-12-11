import { useState } from 'react';
import { X } from 'lucide-react';
import MainLayout from '@/components/layout/MainLayout';
import { AddNoteCTA } from '@/components/notes-feed/AddNoteCTA';
import { NotesFeedEmptyState } from '@/components/notes-feed/NotesFeedEmptyState';
import { NotesFeedToolbar } from '@/components/notes-feed/NotesFeedFilters';
import { NotesTimeline } from '@/components/notes-feed/NotesTimeline';
import { ArchivePrompt, NotesHistory } from '@/components/notes-feed/NotesHistory';
import { useNotesJournal } from '@/components/notes-feed/useNotesJournal';
import { ProjectPicker, ProjectStrip } from '@/components/notes-feed/NotesProjects';
import { MonthIndex, NotesSearch } from '@/components/notes-feed/NotesArchiveNav';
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
  const [history, setHistory] = useState<Note | null>(null);
  const { feed, filters, projectProps, selected, visible, unavailable, showNewer, loadMore } =
    useNotesJournal(diamond, coloring);
  const { search, grid, craft, onSearch, onClearFilters, hasActiveFilters } = filters;
  return (
    <div className="relative mx-auto max-w-[1280px] px-3 py-5 sm:px-6">
      <div className="mx-auto max-w-[580px]">
        <header className="flex items-center justify-between gap-2">
          <h1 className="font-handwritten text-4xl leading-tight tracking-tight sm:text-[42px]">
            Notes
          </h1>
          <div className="flex items-center gap-3 sm:gap-5">
            {projectProps.projects.length > 0 && <ProjectPicker {...projectProps} />}
            <AddNoteCTA
              selected={selected}
              verticals={{ diamond_painting: diamond, coloring_books: coloring }}
            />
          </div>
        </header>
        {projectProps.projects.length > 0 && <ProjectStrip {...projectProps} />}
        <NotesFeedToolbar filters={filters} />
        <ArchivePrompt feed={feed} />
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
            {showNewer && (
              <button type="button" className={textLinkActionClass} onClick={showNewer}>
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
      <aside className="notes-sidebar absolute inset-y-6 hidden lg:block">
        <div className="notes-sidebar-content sticky overflow-y-auto px-1 py-1">
          <NotesSearch {...filters} />
          <MonthIndex {...filters} />
        </div>
      </aside>
      <NotesHistory history={history} onClose={() => setHistory(null)} />
    </div>
  );
}
