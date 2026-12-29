import SegmentedControl from '@/components/shared/SegmentedControl';
import { useAppReady } from '@/hooks/useAppReady';
import { cn } from '@/lib/utils';
import { useRef, useState } from 'react';
import {
  CalendarDays,
  Grid,
  List,
  ChevronRight,
  Search,
  NotebookPen,
  Pencil,
  Plus,
  Shuffle,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import MainLayout from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import useDebounce from '@/hooks/useDebounce';
import {
  useCollectionMemberCount,
  useCollectionShelf,
  useCollectionTargets,
  useLibraryCollection,
} from '@/hooks/queries/useLibraryCollections';
import { CollectionArtwork, Mosaic } from '@/features/collections/CollectionArtwork';
import {
  CollectionBack,
  CollectionLoadError,
  CollectionPager,
} from '@/features/collections/CollectionControls';
import { useCollectionReturn } from '@/features/collections/useCollectionReturn';
import { CollectionEditor } from '@/features/collections/CollectionEditor';
import {
  CollectionPicker,
  CollectionTargetLabel,
  CollectionHistoryFilters,
  HistoryLabel,
} from '@/features/collections/CollectionPicker';
import { collectionSpinsEnabled, collectionsEnabled } from '@/features/collections/flags';
import {
  collectionDateRange,
  craftCounts,
  memberKey,
} from '@/features/collections/libraryCollectionModel';
import { getColoringPageDetailPath } from '@/pages/coloringBookNavigation';
import type {
  CollectionTarget,
  CollectionHistory,
} from '@/services/pocketbase/libraryCollections.service';

function readPage(value: string | null) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1;
}

function itemCount(total: number) {
  return `${total} ${total === 1 ? 'item' : 'items'}`;
}

function CollectionShelf({ user }: { user: string }) {
  const [create, setCreate] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { back } = useCollectionReturn('/dashboard', 'library');
  const verticals = useEnabledVerticals(user);
  const query = params.get('q') ?? '';
  const search = useDebounce(query.trim(), 200);
  const page = readPage(params.get('page'));
  const visibility = {
    kits: verticals.diamond_painting,
    pages: verticals.coloring_books,
    history: false,
  };
  const shelf = useCollectionShelf(user, page, search, visibility, !verticals.isLoading);
  const showSearch = Boolean(query || search || page > 1 || shelf.data?.items.length);
  const path = location.pathname + location.search;
  const source = { returnTo: path, collectionHistory: true };

  function close() {
    setCreate(false);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }

  return (
    <>
      <CollectionBack label="Library" onClick={back} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-handwritten text-4xl leading-tight">Collections</h1>
        <Button
          type="button"
          onClick={event => {
            trigger.current = event.currentTarget;
            setCreate(true);
          }}
        >
          <Plus aria-hidden /> New collection
        </Button>
      </div>
      {showSearch && (
        <div className="relative max-w-md">
          <Search
            aria-hidden
            className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            className="min-h-11 pl-10 text-base"
            type="search"
            aria-label="Search collections"
            placeholder="Search collections"
            maxLength={80}
            value={query}
            onChange={event => {
              const value = event.target.value;
              setParams(value ? { q: value } : {}, {
                replace: true,
                state: location.state,
                preventScrollReset: true,
              });
            }}
          />
        </div>
      )}
      {shelf.isError ? (
        <CollectionLoadError
          label="Could not load collections."
          retry={() => void shelf.refetch()}
        />
      ) : shelf.isPending || query.trim() !== search ? (
        <p role="status">Loading collections…</p>
      ) : shelf.data.items.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shelf.data.items.map(collection => (
            <li key={collection.id} className="min-w-0">
              <Link
                id={`collection-item-${collection.id}`}
                to={`/collections/${collection.id}`}
                state={source}
                className="border-border/60 bg-card hover:border-primary focus-visible:ring-ring block h-full overflow-hidden rounded-lg border focus-visible:ring-2"
              >
                <Mosaic items={collection.covers} />
                <span className="block p-3">
                  <strong className="block wrap-anywhere">{collection.name}</strong>
                  <span className="text-muted-foreground block text-sm whitespace-pre-line">
                    {craftCounts(collection.projectCount, collection.pageCount, '\n')}
                  </span>
                  {collection.start_day && (
                    <span className="text-muted-foreground block text-sm">
                      {collectionDateRange(collection)}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">
          {search
            ? 'No matching collections.'
            : page > 1
              ? 'No collections on this page.'
              : 'Group diamond painting kits and/or coloring pages from your Library.'}
        </p>
      )}
      <CollectionPager
        page={page}
        totalPages={shelf.data?.totalPages ?? 1}
        onChange={next => {
          const value = new URLSearchParams(params);
          if (next === 1) value.delete('page');
          else value.set('page', String(next));
          setParams(value, { replace: true, state: location.state });
        }}
      />
      {create && (
        <CollectionEditor
          user={user}
          onClose={close}
          onDelete={close}
          onSave={row => {
            setCreate(false);
            void navigate(`/collections/${row.id}`, { state: source });
          }}
        />
      )}
    </>
  );
}

type View = 'list' | 'grid';

function MemberList({
  items,
  from,
  view,
  label,
}: {
  items: CollectionTarget[];
  from: string;
  view: View;
  label: string;
}) {
  if (!items.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{label}</h2>
      <ul
        className={cn('grid gap-3', view === 'grid' && 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4')}
      >
        {items.map(item => {
          const path =
            item.kind === 'project'
              ? `/projects/${item.id}`
              : item.bookId &&
                getColoringPageDetailPath(item.bookId, item.id, '/dashboard?craft=coloring');
          if (!path) return null;
          return (
            <li key={memberKey(item)}>
              <Link
                id={`collection-item-${memberKey(item)}`}
                to={path}
                state={{ from: 'collection', returnTo: from, collectionHistory: true }}
                className={cn(
                  'border-border/60 bg-card hover:bg-secondary focus-visible:ring-ring flex h-full gap-3 overflow-hidden rounded-lg border focus-visible:ring-2',
                  view === 'grid' ? 'flex-col pb-3' : 'items-center p-2'
                )}
              >
                {view === 'list' ? (
                  <>
                    <CollectionTargetLabel item={item} />
                    <ChevronRight aria-hidden className="text-muted-foreground size-4 shrink-0" />
                  </>
                ) : (
                  <>
                    <span className="aspect-square w-full overflow-hidden">
                      <CollectionArtwork item={item} />
                    </span>
                    <span className="px-3 wrap-anywhere">
                      <strong className="block">{item.title}</strong>
                      <HistoryLabel status={item.status} />
                      {item.subtitle && (
                        <span className="text-muted-foreground text-sm">{item.subtitle}</span>
                      )}
                    </span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CollectionDetail({ user, id }: { user: string; id: string }) {
  const [dialog, setDialog] = useState<'editor' | 'picker' | null>(null);
  const preference = 'og:collection-layout:' + user;
  const [view, setView] = useState<View>(() => {
    try {
      return localStorage.getItem(preference) === 'grid' ? 'grid' : 'list';
    } catch {
      return 'list';
    }
  });
  function changeView(next: View) {
    setView(next);
    try {
      localStorage.setItem(preference, next);
    } catch {
      // The selection still works in browsers that block storage.
    }
  }
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const kitPage = readPage(params.get('kits'));
  const colorPage = readPage(params.get('pages'));
  const legacyHistory = params.get('history') === '1';
  const history = {
    archived: legacyHistory || params.get('archived') === '1',
    destashed: legacyHistory || params.get('destashed') === '1',
  };
  function updateHistory(value: CollectionHistory) {
    const next = new URLSearchParams(params);
    next.delete('history');
    next.delete('kits');
    next.delete('pages');
    for (const status of ['archived', 'destashed'] as const) {
      if (value[status]) next.set(status, '1');
      else next.delete(status);
    }
    setParams(next, { replace: true, state: location.state, preventScrollReset: true });
  }
  function updateView(field: 'kits' | 'pages', value: number) {
    const next = new URLSearchParams(params);
    if (value === 1) next.delete(field);
    else next.set(field, String(value));
    setParams(next, { replace: true, state: location.state, preventScrollReset: true });
  }
  const { back } = useCollectionReturn('/collections', 'collection');
  const collection = useLibraryCollection(user, id);
  const verticals = useEnabledVerticals(user);
  const source = location.pathname + location.search;
  const count = useCollectionMemberCount(user, collection.data ? id : '');
  const kitsEnabled = !verticals.isLoading && verticals.diamond_painting;
  const pagesEnabled = !verticals.isLoading && verticals.coloring_books;
  const kits = useCollectionTargets(
    user,
    { kind: 'project', page: kitPage, search: '', history },
    Boolean(collection.data) && kitsEnabled,
    id
  );
  const pages = useCollectionTargets(
    user,
    { kind: 'page', page: colorPage, search: '', history },
    Boolean(collection.data) && pagesEnabled,
    id
  );
  const total = count.data && count.data.projects + count.data.pages;
  const spinKits = kitsEnabled && Boolean(count.data?.projects);
  const spinPages = pagesEnabled && Boolean(count.data?.pages);
  const visible =
    (kitsEnabled ? (kits.data?.totalItems ?? 0) : 0) +
    (pagesEnabled ? (pages.data?.totalItems ?? 0) : 0);
  const failed = count.isError || (kitsEnabled && kits.isError) || (pagesEnabled && pages.isError);
  const pending =
    count.isPending ||
    verticals.isLoading ||
    (kitsEnabled && kits.isPending) ||
    (pagesEnabled && pages.isPending);
  const hidden = !failed && !pending && total !== undefined ? total - visible : 0;

  function close() {
    setDialog(null);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <CollectionBack label="Collections" onClick={back} />
        {collection.data && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={event => {
              trigger.current = event.currentTarget;
              setDialog('editor');
            }}
          >
            <Pencil aria-hidden /> Edit
          </Button>
        )}
      </div>
      {collection.isError ? (
        <CollectionLoadError
          label="Could not open this collection."
          retry={() => void collection.refetch()}
        />
      ) : !collection.data ? (
        <p role="status">Loading collection…</p>
      ) : (
        <>
          <h1 className="font-handwritten text-4xl leading-tight wrap-anywhere">
            {collection.data.name}
          </h1>
          {collection.data.start_day && (
            <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
              <CalendarDays className="size-4" aria-hidden />
              {collectionDateRange(collection.data)}
            </p>
          )}
          {collection.data.description && (
            <p className="wrap-anywhere whitespace-pre-wrap">{collection.data.description}</p>
          )}
          {total === 0 && (
            <p className="text-muted-foreground">
              Choose diamond painting kits and/or coloring pages from your Library.
            </p>
          )}
          <div className={cn('flex flex-wrap gap-2', !!total && 'max-sm:[&>a]:flex-1')}>
            <Button
              type="button"
              className={total ? 'max-sm:w-full' : undefined}
              disabled={verticals.isLoading}
              onClick={event => {
                trigger.current = event.currentTarget;
                setDialog('picker');
              }}
            >
              <Plus aria-hidden /> Add items
            </Button>
            {!!total && (
              <>
                <Button asChild variant="secondary">
                  <Link to={`/notes?collection=${id}&suggest=${id}`} state={{ fromCollection: id }}>
                    <NotebookPen aria-hidden /> View notes
                  </Link>
                </Button>
                {collectionSpinsEnabled() && (spinKits || spinPages) && (
                  <Button asChild variant="secondary">
                    <Link to={'/randomizer?collection=' + id} state={{ fromCollection: id }}>
                      <Shuffle aria-hidden /> Randomizer
                    </Link>
                  </Button>
                )}
              </>
            )}
          </div>
          {(hidden > 0 || history.archived || history.destashed) && (
            <div>
              <CollectionHistoryFilters history={history} onChange={updateHistory} />
              {hidden > 0 && (
                <p className="text-muted-foreground text-sm">
                  {itemCount(hidden)} hidden.
                  {(!kitsEnabled && count.data?.projects) || (!pagesEnabled && count.data?.pages)
                    ? ' Enable the other craft in Settings to show its items.'
                    : ''}
                </p>
              )}
            </div>
          )}
          {visible > 0 && (
            <SegmentedControl<View>
              ariaLabel="Collection view"
              className="w-fit"
              value={view}
              options={[
                { value: 'list', label: 'List', icon: List },
                { value: 'grid', label: 'Grid', icon: Grid },
              ]}
              onValueChange={changeView}
            />
          )}
          {failed ? (
            <CollectionLoadError
              label="Could not load members."
              retry={() => {
                void count.refetch();
                if (kitsEnabled) void kits.refetch();
                if (pagesEnabled) void pages.refetch();
              }}
            />
          ) : pending ? (
            <p role="status">Loading members…</p>
          ) : total === 0 ? null : (
            <>
              {kitsEnabled && kits.data && (
                <>
                  <MemberList
                    items={kits.data.items}
                    from={source}
                    view={view}
                    label={craftCounts(kits.data.totalItems, 0)}
                  />
                  <CollectionPager
                    page={kitPage}
                    label="Kit results pages"
                    totalPages={kits.data.totalPages}
                    onChange={next => updateView('kits', next)}
                  />
                </>
              )}
              {pagesEnabled && pages.data && (
                <>
                  <MemberList
                    items={pages.data.items}
                    from={source}
                    view={view}
                    label={craftCounts(0, pages.data.totalItems)}
                  />
                  <CollectionPager
                    page={colorPage}
                    label="Coloring results pages"
                    totalPages={pages.data.totalPages}
                    onChange={next => updateView('pages', next)}
                  />
                </>
              )}
            </>
          )}
          {dialog === 'editor' && (
            <CollectionEditor
              user={user}
              collection={collection.data}
              onClose={close}
              onSave={close}
              onDelete={back}
            />
          )}
          {dialog === 'picker' && (
            <CollectionPicker
              user={user}
              parent={id}
              title={collection.data.name}
              memberCount={total ?? 0}
              projectCount={count.data?.projects}
              pageCount={count.data?.pages}
              visibility={{ kits: kitsEnabled, pages: pagesEnabled, history }}
              onClose={close}
            />
          )}
        </>
      )}
    </>
  );
}

export default function CollectionsPage() {
  const { user } = useAuth();
  const { id } = useParams();
  useAppReady();
  if (!user || !collectionsEnabled()) return null;
  return (
    <MainLayout currentPage="Library">
      <section className="mx-auto w-full max-w-[1000px] space-y-4 px-4 pt-4 pb-16 sm:px-6 lg:pt-6">
        {id ? (
          <CollectionDetail key={`${user.id}:${id}`} user={user.id} id={id} />
        ) : (
          <CollectionShelf key={user.id} user={user.id} />
        )}
      </section>
    </MainLayout>
  );
}
