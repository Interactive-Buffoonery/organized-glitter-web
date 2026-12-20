import { useRef, useState } from 'react';
import {
  CalendarDays,
  Layers,
  LockKeyhole,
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
import { CollectionArtwork } from '@/features/collections/CollectionArtwork';
import {
  CollectionBack,
  CollectionDialog,
  CollectionLoadError,
  CollectionPager,
} from '@/features/collections/CollectionControls';
import { useCollectionReturn } from '@/features/collections/useCollectionReturn';
import { CollectionEditor } from '@/features/collections/CollectionEditor';
import { CollectionPicker, CollectionTargetLabel } from '@/features/collections/CollectionPicker';
import { collectionSpinsEnabled, collectionsEnabled } from '@/features/collections/flags';
import { memberKey } from '@/features/collections/libraryCollectionModel';
import { getColoringPageDetailPath } from '@/pages/coloringBookNavigation';
import type { CollectionTarget } from '@/services/pocketbase/libraryCollections.service';
import type { CraftCollection } from '@/features/collections/types';
import { formatDateOnlyForDisplay } from '@/utils/date/timezoneUtils';

function readPage(value: string | null) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1;
}

function itemCount(total: number) {
  return `${total} ${total === 1 ? 'item' : 'items'}`;
}

function dateRange(collection: CraftCollection) {
  if (!collection.start_day) return '';
  const start =
    formatDateOnlyForDisplay(collection.start_day, 'MMM d, yyyy') || collection.start_day;
  if (collection.start_day === collection.end_day) return start;
  const end = formatDateOnlyForDisplay(collection.end_day, 'MMM d, yyyy') || collection.end_day;
  return `${start} to ${end}`;
}

function Mosaic({ items }: { items: CollectionTarget[] }) {
  if (!items.length) {
    return (
      <span className="bg-primary/10 text-primary flex h-24 items-center justify-center">
        <Layers className="size-7" aria-hidden />
      </span>
    );
  }
  return (
    <span className="bg-secondary flex h-24 overflow-hidden">
      {items.map(item => (
        <span key={memberKey(item)} className="min-w-0 flex-1">
          <CollectionArtwork item={item} />
        </span>
      ))}
    </span>
  );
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
      <Input
        type="search"
        aria-label="Search collections"
        placeholder="Search collections"
        maxLength={80}
        value={query}
        className="max-w-md"
        onChange={event => {
          const value = event.target.value;
          setParams(value ? { q: value } : {}, {
            replace: true,
            state: location.state,
            preventScrollReset: true,
          });
        }}
      />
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
                  <span className="text-muted-foreground block text-sm">
                    {itemCount(collection.projectCount + collection.pageCount)}
                    {collection.start_day && ` · ${dateRange(collection)}`}
                  </span>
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
              : 'Group kits and coloring pages from your Library.'}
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
      <p className="border-border/60 text-muted-foreground flex items-center gap-2 border-t pt-4 text-sm">
        <LockKeyhole className="size-4" aria-hidden /> Only you can see your collections.
      </p>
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

function MemberList({ items, from }: { items: CollectionTarget[]; from: string }) {
  if (!items.length) return null;
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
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
              className="border-border/60 hover:bg-secondary focus-visible:ring-ring flex h-full items-center gap-3 rounded-md border p-2 focus-visible:ring-2"
            >
              <CollectionTargetLabel item={item} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function CollectionDetail({ user, id }: { user: string; id: string }) {
  const [dialog, setDialog] = useState<'editor' | 'picker' | 'spin' | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const kitPage = readPage(params.get('kits'));
  const colorPage = readPage(params.get('pages'));
  const history = params.get('history') === '1';
  function updateView(field: 'kits' | 'pages' | 'history', value: number) {
    const next = new URLSearchParams(params);
    if (field === 'history') {
      next.delete('kits');
      next.delete('pages');
      if (value) next.set('history', '1');
      else next.delete('history');
    } else if (value === 1) next.delete(field);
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
  const spinHref = (coloring: boolean) =>
    `/randomizer?collection=${id}${coloring ? '&mode=coloring-page' : ''}`;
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
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {collection.data.start_day && (
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-4" aria-hidden /> {dateRange(collection.data)}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <LockKeyhole className="size-4" aria-hidden /> Private
            </span>
          </div>
          {collection.data.description && (
            <p className="wrap-anywhere whitespace-pre-wrap">{collection.data.description}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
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
                {collectionSpinsEnabled() &&
                  (spinKits || spinPages) &&
                  (spinKits && spinPages ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={event => {
                        trigger.current = event.currentTarget;
                        setDialog('spin');
                      }}
                    >
                      <Shuffle aria-hidden /> Randomizer
                    </Button>
                  ) : (
                    <Button asChild variant="secondary">
                      <Link to={spinHref(spinPages)} state={{ fromCollection: id }}>
                        <Shuffle aria-hidden /> Randomizer
                      </Link>
                    </Button>
                  ))}
              </>
            )}
          </div>
          <div className="border-border/60 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            <h2 className="text-lg font-semibold">
              {total === undefined ? 'Items' : itemCount(total)}
            </h2>
            {!!total && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={verticals.isLoading}
                onClick={event => {
                  trigger.current = event.currentTarget;
                  setDialog('picker');
                }}
              >
                <Layers aria-hidden /> Manage
              </Button>
            )}
          </div>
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
          ) : total === 0 ? (
            <p className="text-muted-foreground">
              Choose kits or individual coloring pages from your Library.
            </p>
          ) : (
            <>
              {kitsEnabled && kits.data && (
                <>
                  <MemberList items={kits.data.items} from={source} />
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
                  <MemberList items={pages.data.items} from={source} />
                  <CollectionPager
                    page={colorPage}
                    label="Coloring results pages"
                    totalPages={pages.data.totalPages}
                    onChange={next => updateView('pages', next)}
                  />
                </>
              )}
              {(hidden > 0 || history) && (
                <div className="text-muted-foreground space-y-2 text-sm">
                  {hidden > 0 && (
                    <p>
                      {visible === 0 ? 'All members are hidden.' : `${itemCount(hidden)} hidden.`}{' '}
                      {!kitsEnabled || !pagesEnabled
                        ? 'Enable the other craft in Settings to show its items.'
                        : ''}
                    </p>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => updateView('history', history ? 0 : 1)}
                  >
                    {history ? 'Hide archived and destashed' : 'Show archived and destashed'}
                  </Button>
                </div>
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
              visibility={{ kits: kitsEnabled, pages: pagesEnabled, history }}
              onClose={close}
            />
          )}
          {dialog === 'spin' && (
            <CollectionDialog title="Choose a craft" onClose={close}>
              <div className="grid gap-2">
                <Button asChild variant="outline">
                  <Link to={spinHref(false)} state={{ fromCollection: id }}>
                    Diamond paintings
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to={spinHref(true)} state={{ fromCollection: id }}>
                    Coloring pages
                  </Link>
                </Button>
              </div>
            </CollectionDialog>
          )}
        </>
      )}
    </>
  );
}

export default function CollectionsPage() {
  const { user } = useAuth();
  const { id } = useParams();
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
