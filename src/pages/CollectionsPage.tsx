import { formatKitMeasurements } from '@/components/shared/libraryPresentation';
import { StatusLabel } from '@/components/shared/StatusLabel';
import { getProjectStatusPresentation } from '@/components/projects/projectStatusPresentation';
import { COLORING_PAGE_STATUS_LABEL, COLORING_PAGE_STATUS_DOT } from '@/utils/statusColors';
import { notify, notifyError } from '@/lib/notifications';
import { useLibraryCollectionMutation } from '@/hooks/mutations/useLibraryCollectionMutation';
import SegmentedControl from '@/components/shared/SegmentedControl';
import { useAppReady } from '@/hooks/useAppReady';
import { cn } from '@/lib/utils';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CalendarDays,
  Grid2X2,
  List,
  CircleMinus,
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
import { AutoAddSummary } from '@/features/collections/AutoAddSummary';
import { CollectionEditor } from '@/features/collections/CollectionEditor';
import {
  CollectionPicker,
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
import {
  saveLibraryMembership,
  type CollectionTarget,
  type CollectionHistory,
} from '@/services/pocketbase/libraryCollections.service';

function setPageParam(next: URLSearchParams, field: 'kits' | 'pages', value: number) {
  if (value === 1) next.delete(field);
  else next.set(field, String(value));
}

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

function MemberDetails({ item, view }: { item: CollectionTarget; view: View }) {
  const { size, shape } = formatKitMeasurements({
    width: item.kit?.width || undefined,
    height: item.kit?.height || undefined,
    drillShape: item.kit?.drill_shape || undefined,
  });
  const description = item.subtitle || [size, shape].filter(Boolean).join(' · ');
  const status = item.kit?.status
    ? getProjectStatusPresentation(item.kit.status)
    : item.pageStatus
      ? {
          label: COLORING_PAGE_STATUS_LABEL[item.pageStatus],
          dotClassName: COLORING_PAGE_STATUS_DOT[item.pageStatus],
        }
      : null;
  return (
    <span
      className={cn(
        'flex min-w-0 flex-1 flex-col gap-1',
        view === 'grid' ? 'px-3' : 'sm:flex-row sm:items-center sm:gap-4'
      )}
    >
      <span className="min-w-0 flex-1 wrap-anywhere">
        <strong className="block">{item.title}</strong>
        {(!item.kit || !status) && <HistoryLabel status={item.status} />}
        {description && <span className="text-muted-foreground block text-sm">{description}</span>}
      </span>
      {status && (
        <span className="text-sm font-semibold">
          <StatusLabel label={status.label} dotClassName={status.dotClassName} />
        </span>
      )}
    </span>
  );
}

function MemberList({
  items,
  from,
  view,
  label,
  controls,
  removing,
  onRemove,
}: {
  controls?: ReactNode;
  removing: boolean;
  onRemove: (item: CollectionTarget) => void;
  items: CollectionTarget[];
  from: string;
  view: View;
  label: string;
}) {
  if (!items.length) return null;
  return (
    <section className="space-y-3 sm:border-t sm:pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{label}</h2>
        {controls}
      </div>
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
            <li
              key={memberKey(item)}
              className="border-border/60 bg-card relative overflow-hidden rounded-lg border"
            >
              <Link
                id={`collection-item-${memberKey(item)}`}
                to={path}
                state={{ from: 'collection', returnTo: from, collectionHistory: true }}
                className={cn(
                  'hover:bg-secondary focus-visible:ring-ring flex h-full gap-3 rounded-lg focus-visible:ring-2 focus-visible:ring-inset',
                  view === 'grid' ? 'flex-col pb-3' : 'items-center p-2 pr-14'
                )}
              >
                <span
                  className={cn(
                    'shrink-0 overflow-hidden',
                    item.kind === 'page' ? 'aspect-[3/4]' : 'aspect-square',
                    view === 'grid' ? 'w-full' : 'h-12 rounded-md sm:h-24'
                  )}
                >
                  <CollectionArtwork item={item} />
                </span>
                <MemberDetails item={item} view={view} />
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn(
                  'absolute right-1 size-11 rounded-full',
                  view === 'grid' ? 'bg-card top-1' : 'top-1/2 -translate-y-1/2'
                )}
                aria-label={`Remove ${item.title}${item.subtitle ? ', ' + item.subtitle : ''} from collection`}
                disabled={removing}
                onClick={() => onRemove(item)}
              >
                <CircleMinus aria-hidden className="size-5" />
              </Button>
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
    setPageParam(next, field, value);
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

  const membership = useLibraryCollectionMutation<void>();
  async function changeMembership(item: CollectionTarget, present: boolean) {
    const name = collection.data?.name;
    try {
      await membership.mutateAsync(async () => {
        const failures = await saveLibraryMembership(user, [
          { parent: id, item, label: item.title, present },
        ]);
        if (failures.length) throw new Error('Membership change failed');
      });
      if (!present) {
        notify({
          kind: 'info',
          title: `Removed from ${name}`,
          action: { label: 'Undo', onClick: () => void changeMembership(item, true) },
          position: 'bottom-center',
        });
      }
    } catch {
      notifyError(
        present ? 'Could not restore item to collection.' : 'Could not remove item from collection.'
      );
    }
  }
  const lastKitPage = Math.max(1, kits.data?.totalPages ?? kitPage);
  const lastColorPage = Math.max(1, pages.data?.totalPages ?? colorPage);
  const kitOverflow = kitsEnabled && kits.isSuccess && !kits.isFetching && kitPage > lastKitPage;
  const colorOverflow =
    pagesEnabled && pages.isSuccess && !pages.isFetching && colorPage > lastColorPage;
  useEffect(() => {
    if (!kitOverflow && !colorOverflow) return;
    const next = new URLSearchParams(params);
    if (kitOverflow) setPageParam(next, 'kits', lastKitPage);
    if (colorOverflow) setPageParam(next, 'pages', lastColorPage);
    setParams(next, { replace: true, state: location.state, preventScrollReset: true });
  }, [kitOverflow, colorOverflow, lastKitPage, lastColorPage, params, setParams, location.state]);

  const controls = (
    <SegmentedControl<View>
      ariaLabel="Collection view"
      className="w-fit"
      buttonClassName="gap-1 px-2"
      value={view}
      options={[
        { value: 'grid', label: 'Grid', icon: Grid2X2 },
        { value: 'list', label: 'List', icon: List },
      ]}
      onValueChange={changeView}
    />
  );
  const memberActions = {
    removing: membership.isPending,
    onRemove: (item: CollectionTarget) => void changeMembership(item, false),
  };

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
          <div className="space-y-4 sm:space-y-2">
            <h1 className="font-handwritten text-4xl leading-tight wrap-anywhere">
              {collection.data.name}
            </h1>
            {(collection.data.auto_project_tag || collection.data.auto_page_tag) && (
              <AutoAddSummary key={id} user={user} collection={collection.data} />
            )}
            {collection.data.start_day && (
              <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
                <CalendarDays className="size-4" aria-hidden />
                {collectionDateRange(collection.data)}
              </p>
            )}
            {collection.data.description && (
              <p className="wrap-anywhere whitespace-pre-wrap">{collection.data.description}</p>
            )}
          </div>
          <div className={cn('space-y-4', total === 0 && 'sm:border-t sm:py-8 sm:text-center')}>
            {total === 0 && (
              <p className="text-muted-foreground">
                Choose diamond painting kits and/or coloring pages from your Library.
              </p>
            )}
            <div
              className={cn('grid gap-2 sm:flex sm:flex-wrap', total === 0 && 'sm:justify-center')}
            >
              <Button
                type="button"
                className="w-full sm:w-auto"
                disabled={verticals.isLoading || membership.isPending}
                onClick={event => {
                  trigger.current = event.currentTarget;
                  setDialog('picker');
                }}
              >
                <Plus aria-hidden /> Add items
              </Button>
              {!!total && (
                <div className="flex gap-2">
                  <Button
                    asChild
                    variant="secondary"
                    className="min-w-0 flex-1 gap-1 px-1 sm:flex-none sm:gap-2 sm:px-4"
                  >
                    <Link
                      to={`/notes?collection=${id}&suggest=${id}`}
                      state={{ fromCollection: id }}
                    >
                      <NotebookPen aria-hidden /> View notes
                    </Link>
                  </Button>
                  {collectionSpinsEnabled() && (spinKits || spinPages) && (
                    <Button
                      asChild
                      variant="secondary"
                      className="min-w-0 flex-1 gap-1 px-1 sm:flex-none sm:gap-2 sm:px-4"
                    >
                      <Link to={'/randomizer?collection=' + id} state={{ fromCollection: id }}>
                        <Shuffle aria-hidden /> Randomizer
                      </Link>
                    </Button>
                  )}
                </div>
              )}
            </div>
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
                    {...memberActions}
                    controls={controls}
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
                    {...memberActions}
                    controls={kitsEnabled && kits.data?.items.length ? null : controls}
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
