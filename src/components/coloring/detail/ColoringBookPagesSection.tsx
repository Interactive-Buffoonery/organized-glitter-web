import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { getColoringCompletedPages } from '@/components/coloring/coloringBookPresentation';
import { ContactSheetCell } from '@/components/coloring/ContactSheetCell';
import { ColoringBookHistory } from './ColoringBookHistory';
import { ColoringBookPageStatus } from './ColoringBookPageStatus';
import { ColoringDetailRefreshNotice } from '@/components/coloring/detail/ColoringDetailRefreshNotice';
import { SectionHeading } from '@/components/shared/Section';
import { Button } from '@/components/ui/button';
import { ErrorHandler } from '@/services/pocketbase/base/ErrorHandler';
import type { ColoringBookDTO, ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import { countUnit } from '@/utils/countUnit';

interface ColoringBookPagesSectionProps {
  book: ColoringBookDTO;
  pages: ColoringPageDTO[];
  accountId?: string;
  isLoading: boolean;
  error: unknown;
  hasLoadedData: boolean;
  isFetching: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  latestPhotos?: Record<string, string>;
  returnTo: string;
}

const filters = ['All', 'In progress', 'Done', 'Not started'] as const;
type PageFilter = (typeof filters)[number];

type GridView = { filter: PageFilter; expanded: boolean; pageId?: string };
const gridViews = new Map<string, GridView>();

function rememberGrid(entry: string | undefined, view: GridView) {
  if (!entry) return;
  gridViews.delete(entry);
  gridViews.set(entry, view);
  if (gridViews.size > 20) {
    const oldest = gridViews.keys().next().value;
    if (oldest) gridViews.delete(oldest);
  }
}

const matches = (page: ColoringPageDTO, filter: PageFilter) =>
  filter === 'All' ||
  (filter === 'Done'
    ? page.status === 'completed'
    : filter === 'Not started'
      ? page.status === 'not_started'
      : page.status !== 'completed' && page.status !== 'not_started');

function focusPage(pageId: string) {
  const tile = document.getElementById(`book-grid-page-${pageId}`);
  tile?.scrollIntoView?.({ block: 'center' });
  tile?.focus({ preventScroll: true });
}

export const ColoringBookPagesSection = ({
  book,
  pages,
  accountId,
  isLoading,
  error,
  hasLoadedData,
  isFetching,
  isRetrying,
  onRetry,
  latestPhotos = {},
  returnTo,
}: ColoringBookPagesSectionProps) => {
  const failure = error ? ErrorHandler.handleError(error) : null;
  const accessFailed = ErrorHandler.isAccessFailure(failure?.type);
  const showPages = !accessFailed && (!error || hasLoadedData);
  const location = useLocation();
  const section = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (location.hash !== '#pages' || isLoading) return;
    const frame = requestAnimationFrame(() => section.current?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [location.hash, isLoading]);
  const entry = accountId ? `${accountId}:${location.key}:${book.id}` : undefined;
  const [view, setView] = useState<GridView>(() => {
    const saved = entry && gridViews.get(entry);
    if (saved) return saved;
    const grid = location.state?.bookGrid as GridView | undefined;
    if (grid && filters.includes(grid.filter) && typeof grid.pageId === 'string') return grid;
    return { filter: 'All', expanded: false };
  });
  const returned = view.pageId ? pages.find(page => page.id === view.pageId) : undefined;
  const outsideFilter = returned && !matches(returned, view.filter);
  const filter = outsideFilter ? 'All' : view.filter;
  const expanded = outsideFilter || view.expanded;
  const returnPage = useRef(view.pageId);
  useLayoutEffect(() => {
    const id = returnPage.current;
    if (!id || isLoading || !showPages || !pages.length) return;
    const frame = requestAnimationFrame(() => {
      returnPage.current = undefined;
      focusPage(id);
    });
    return () => cancelAnimationFrame(frame);
  }, [isLoading, showPages, pages.length]);
  useLayoutEffect(() => {
    rememberGrid(entry, { filter, expanded, pageId: view.pageId });
  }, [entry, filter, expanded, view.pageId]);
  const [editedPageId, setEditedPageId] = useState<string | null>(null);
  const featuredPage =
    pages.find(page => page.id === editedPageId) ??
    pages.find(page => page.status === 'in_progress') ??
    pages.find(page => page.status === 'palette_chosen' || page.status === 'on_hold') ??
    pages[0];
  const filtered = pages.filter(page => matches(page, filter));
  const displayed = filter === 'All' && !expanded ? filtered.slice(0, 18) : filtered;
  const pageCountLabel = `${pages.length} ${countUnit(pages.length, 'page')}`;

  return (
    <section ref={section} className="scroll-mt-20 space-y-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <SectionHeading>Pages</SectionHeading>
        {showPages && (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 sm:order-last">
            <span className="text-muted-foreground text-sm">
              {getColoringCompletedPages(book)} of {book.totalPages} done
            </span>
            {!isLoading && accountId && (
              <ColoringBookHistory
                bookId={book.id}
                accountId={accountId}
                isMystery={book.isMystery}
                pages={pages}
                returnTo={returnTo}
              />
            )}
          </div>
        )}
        {showPages && !isLoading && featuredPage && (
          <div className="max-sm:w-full">
            <ColoringBookPageStatus
              key={featuredPage.id}
              book={book}
              page={featuredPage}
              photo={latestPhotos[featuredPage.id]}
              returnTo={returnTo}
              onEdit={() => setEditedPageId(featuredPage.id)}
            />
          </div>
        )}
      </div>

      {showPages && (
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {pageCountLabel}
        </p>
      )}

      {Boolean(error) && (
        <ColoringDetailRefreshNotice
          kind="book"
          message={
            failure?.type === 'auth'
              ? 'Sign in to view coloring book pages.'
              : failure?.type === 'permission'
                ? 'You cannot view coloring book pages.'
                : failure?.type === 'not_found'
                  ? 'Coloring book pages not found.'
                  : hasLoadedData
                    ? 'Could not refresh coloring book pages. Showing the last loaded pages.'
                    : 'Could not load coloring book pages.'
          }
          retryable={failure?.retryable ?? false}
          onRetry={onRetry}
          isRetrying={isFetching || isRetrying}
        />
      )}

      {showPages && !isLoading && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter pages"
          >
            {filters.map(label => (
              <Button
                key={label}
                type="button"
                variant="ghost"
                aria-pressed={filter === label}
                onClick={() => setView({ filter: label, expanded })}
                className={
                  filter === label
                    ? 'bg-foreground text-background hover:bg-foreground hover:text-background min-h-11 shrink-0 rounded-full border px-2.5 text-xs'
                    : 'border-border text-muted-foreground min-h-11 shrink-0 rounded-full border px-2.5 text-xs'
                }
              >
                {label} {pages.filter(page => matches(page, label)).length}
              </Button>
            ))}
          </div>
          {pages.length > 0 && (
            <select
              aria-label="Go to page"
              value=""
              className="border-border bg-background focus-visible:ring-ring min-h-11 max-w-full rounded-md border px-2 text-sm focus-visible:ring-2"
              onChange={event => {
                const pageId = event.target.value;
                if (!pageId) return;
                flushSync(() => {
                  setView({ filter: 'All', expanded: true });
                });
                focusPage(pageId);
              }}
            >
              <option value="">Go to page</option>
              {pages.map(page => (
                <option key={page.id} value={page.id}>
                  Page {page.pageNumber}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {!showPages ? null : isLoading ? (
        <div className="flex justify-center py-12" role="status">
          <Loader2 className="text-muted-foreground size-8 animate-spin" />
          <span className="sr-only">Loading pages</span>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-10">
          {displayed.map(page => (
            <ContactSheetCell
              key={page.id}
              id={`book-grid-page-${page.id}`}
              gridView={{ filter, expanded }}
              onOpenPage={pageId => rememberGrid(entry, { filter, expanded, pageId })}
              bookId={book.id}
              page={page}
              latestPhoto={latestPhotos[page.id]}
              returnTo={returnTo}
              isMysteryBook={book.isMystery}
            />
          ))}
        </div>
      )}
      {showPages && !isLoading && filter === 'All' && !expanded && pages.length > 18 && (
        <Button
          type="button"
          variant="link"
          className="text-foreground decoration-primary/50 min-h-11 px-0 underline decoration-2 underline-offset-4"
          onClick={() => setView({ filter, expanded: true })}
        >
          Show all {pages.length} pages
        </Button>
      )}
      {showPages && !isLoading && filtered.length === 0 && (
        <p className="text-muted-foreground text-sm">No pages here yet.</p>
      )}
    </section>
  );
};
