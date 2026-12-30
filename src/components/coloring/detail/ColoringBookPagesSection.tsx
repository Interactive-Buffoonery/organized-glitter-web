import { PageTagPicker } from './PageTags';
import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookPageView } from './BookPageView';
import { useBookPageView } from './useBookPageView';
import { flushSync } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { collectionsEnabled } from '@/features/collections/flags';
import { useBookMemberships } from '@/hooks/queries/useLibraryCollections';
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

const ItemCollectionEditor = lazy(() => import('@/features/collections/ItemCollectionEditor'));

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

const selectorClass =
  'border-border bg-background focus-visible:ring-ring min-h-11 flex-1 sm:flex-none max-w-full rounded-md border px-2 text-base focus-visible:ring-2';
const filters = ['All', 'In progress', 'Done', 'Not started'] as const;
type PageFilter = (typeof filters)[number];

type GridView = { filter: PageFilter; pageId?: string };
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
  latestPhotos,
  returnTo,
}: ColoringBookPagesSectionProps) => {
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [tagging, setTagging] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const selectButton = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const canCollect = Boolean(accountId && collectionsEnabled());
  const selecting = canCollect && selection !== null;
  const memberships = useBookMemberships(accountId ?? '', canCollect ? book.id : undefined);
  const pageCollections = useMemo(() => {
    const names = new Map<string, string[]>();
    for (const row of memberships.data ?? []) {
      const name = row.expand?.parent?.name;
      if (!name) continue;
      const existing = names.get(row.page);
      if (existing) existing.push(name);
      else names.set(row.page, [name]);
    }
    return names;
  }, [memberships.data]);
  const selected = pages.filter(page => selection?.has(page.id));
  const layout = useBookPageView(
    book.id,
    accountId,
    pages.length && (latestPhotos || pages.every(page => page.photos.length))
      ? pages.every(page => page.photos.length || latestPhotos?.[page.id])
      : undefined
  );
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
    return { filter: 'All' };
  });
  const returned = view.pageId ? pages.find(page => page.id === view.pageId) : undefined;
  const outsideFilter = returned && !matches(returned, view.filter);
  const filter = outsideFilter ? 'All' : view.filter;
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
    rememberGrid(entry, { filter, pageId: view.pageId });
  }, [entry, filter, view.pageId]);
  const [editedPageId, setEditedPageId] = useState<string | null>(null);
  const featuredPage =
    pages.find(page => page.id === editedPageId) ??
    pages.find(page => page.status === 'in_progress') ??
    pages.find(page => page.status === 'palette_chosen' || page.status === 'on_hold') ??
    pages[0];
  const filtered = pages.filter(page => matches(page, filter));
  const list = layout.layout === 'list';
  const pageCountLabel = `${pages.length} ${countUnit(pages.length, 'page')}`;

  function startSelection() {
    flushSync(() => setSelection(new Set()));
    if (filtered.length) focusPage(filtered[0].id);
    else section.current?.scrollIntoView?.({ block: 'start' });
  }

  function cancelSelection() {
    flushSync(() => setSelection(null));
    selectButton.current?.focus();
  }

  return (
    <section ref={section} className={`scroll-mt-20 space-y-2 ${selecting ? 'max-lg:pb-36' : ''}`}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <SectionHeading>Pages</SectionHeading>
        {showPages && (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 sm:order-last">
            <span className="text-muted-foreground text-sm">
              {getColoringCompletedPages(book)} of {book.totalPages} done
            </span>
            {!isLoading && canCollect && pages.length > 0 && !selecting && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 px-2"
                ref={selectButton}
                onClick={startSelection}
              >
                Select pages
              </Button>
            )}
            {!isLoading && accountId && (
              <ColoringBookHistory
                bookId={book.id}
                accountId={accountId}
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
              photo={latestPhotos?.[featuredPage.id]}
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
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter pages">
          {filters.map(label => (
            <Button
              key={label}
              type="button"
              variant="ghost"
              aria-pressed={filter === label}
              onClick={() => setView({ filter: label })}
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
      )}
      {showPages && !isLoading && pages.length > 0 && (
        <div ref={layout.toolbar} className="sticky top-[var(--site-header-total-height)] z-10">
          <div className="palette-sticky-row bg-background/95 flex flex-wrap items-center justify-between gap-2 py-1 backdrop-blur-md">
            <select
              aria-label="Go to page"
              value=""
              className={selectorClass}
              onChange={event => {
                const pageId = event.target.value;
                if (!pageId) return;
                flushSync(() => {
                  setView({ filter: 'All', pageId });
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
            <BookPageView {...layout.picker} />
          </div>
          {selecting && (
            <div
              role="group"
              aria-label="Page selection"
              className="bg-background border-border flex flex-wrap items-center justify-between gap-1 py-2 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:border-t max-lg:px-3 max-lg:pb-[calc(var(--bottom-nav-total-height)+1rem)] lg:border-b max-lg:[.has-sidebar_&]:left-[calc(190px+env(safe-area-inset-left))]"
            >
              <span
                aria-live="polite"
                className="text-sm font-semibold tabular-nums max-[360px]:text-xs"
              >
                {selected.length} selected
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto min-h-11 px-2 max-[360px]:px-1"
                onClick={cancelSelection}
              >
                Cancel
              </Button>
              <div className="flex w-full gap-2 sm:w-auto">
                <Button
                  type="button"
                  className="min-h-11 flex-1 px-2 max-[360px]:text-xs"
                  size="sm"
                  variant="outline"
                  disabled={!selected.length}
                  onClick={() => setTagging(true)}
                >
                  + Add tags
                </Button>
                <Button
                  ref={addButton}
                  type="button"
                  size="sm"
                  className="min-h-11 px-2 max-[360px]:text-xs"
                  disabled={!selected.length}
                  onClick={() => setChoosing(true)}
                >
                  Add to collections
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {!showPages ? null : isLoading ? (
        <div className="flex justify-center py-12" role="status">
          <Loader2 className="text-muted-foreground size-8 animate-spin" />
          <span className="sr-only">Loading pages</span>
        </div>
      ) : (
        <div
          ref={layout.container}
          className={!list ? 'grid gap-2' : selecting ? 'space-y-1' : 'divide-border divide-y'}
          style={
            !list ? { gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))` } : undefined
          }
        >
          {filtered.flatMap((page, index) => {
            const cell = (
              <ContactSheetCell
                key={page.id}
                id={`book-grid-page-${page.id}`}
                list={list}
                collections={canCollect ? pageCollections.get(page.id) : undefined}
                onFocus={id => {
                  layout.lastPage.current = id;
                }}
                selection={
                  selecting && selection
                    ? {
                        checked: selection.has(page.id),
                        toggle: () => {
                          const next = new Set(selection);
                          if (next.has(page.id)) next.delete(page.id);
                          else next.add(page.id);
                          setSelection(next);
                        },
                      }
                    : undefined
                }
                gridView={{ filter }}
                onOpenPage={pageId => rememberGrid(entry, { filter, pageId })}
                bookId={book.id}
                page={page}
                latestPhoto={latestPhotos?.[page.id]}
                returnTo={returnTo}
                isMysteryBook={book.isMystery}
              />
            );
            const start = Math.floor((page.pageNumber - 1) / 10) * 10 + 1;
            if (layout.layout !== 'tens' || (index > 0 && filtered[index - 1].pageNumber >= start))
              return [cell];
            const end = Math.min(start + 9, book.totalPages);
            return [
              <h4 key={'group-' + start} className="col-span-full pt-2 text-sm font-semibold">
                Pages {start}–{end}
              </h4>,
              cell,
            ];
          })}
        </div>
      )}
      {showPages && !isLoading && filtered.length === 0 && (
        <p className="text-muted-foreground text-sm">No pages here yet.</p>
      )}
      {selecting && tagging && accountId && selected.length > 0 && (
        <PageTagPicker
          user={accountId}
          pages={selected.map(page => page.id)}
          onClose={() => setTagging(false)}
          onSaved={() => {
            setTagging(false);
            cancelSelection();
          }}
        />
      )}
      {selecting && choosing && accountId && showPages && selected.length > 0 && (
        <Suspense fallback={<span role="status">Loading collections…</span>}>
          <ItemCollectionEditor
            user={accountId}
            selection={{
              bookId: book.id,
              pages: selected.map(page => ({ id: page.id, title: `Page ${page.pageNumber}` })),
            }}
            onClose={() => setChoosing(false)}
            onSaved={() => {
              setChoosing(false);
              setSelection(null);
            }}
            onCloseAutoFocus={event => {
              event.preventDefault();
              if (addButton.current) addButton.current.focus({ preventScroll: true });
              else focusPage(selected[0].id);
            }}
          />
        </Suspense>
      )}
    </section>
  );
};
