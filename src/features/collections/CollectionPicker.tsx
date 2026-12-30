import { useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import SegmentedControl from '@/components/shared/SegmentedControl';
import useDebounce from '@/hooks/useDebounce';
import {
  useCollectionBooks,
  useCollectionTargets,
  useTargetMembership,
} from '@/hooks/queries/useLibraryCollections';
import type {
  CollectionBook,
  CollectionHistory,
  CollectionTarget,
  CollectionVisibility,
} from '@/services/pocketbase/libraryCollections.service';
import { CollectionArtwork } from './CollectionArtwork';
import { CollectionDialog, CollectionLoadError, CollectionPager } from './CollectionControls';
import { COLLECTION_EDIT_LIMIT, memberKey } from './libraryCollectionModel';
import { useMembershipDraft } from './useMembershipDraft';

export function CollectionHistoryFilters({
  history,
  onChange,
}: {
  history: CollectionHistory;
  onChange: (history: CollectionHistory) => void;
}) {
  return (
    <div className="flex flex-wrap gap-x-4">
      {(['archived', 'destashed'] as const).map(status => (
        <label key={status} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <Checkbox
            className="size-5"
            checked={history[status]}
            onCheckedChange={checked => onChange({ ...history, [status]: checked === true })}
          />
          {status === 'archived' ? 'Archived' : 'Destashed'}
        </label>
      ))}
    </div>
  );
}

export function HistoryLabel({ status }: { status?: string }) {
  if (status !== 'archived' && status !== 'destashed') return null;
  return (
    <span className="text-muted-foreground block text-sm font-normal">
      {status === 'archived' ? 'Archived' : 'Destashed'}
    </span>
  );
}

export function CollectionTargetLabel({ item }: { item: CollectionTarget }) {
  return (
    <>
      <span
        className={`h-12 shrink-0 overflow-hidden rounded-md ${item.kind === 'page' ? 'w-9' : 'w-12'}`}
      >
        <CollectionArtwork item={item} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold wrap-anywhere">{item.title}</span>
        <HistoryLabel status={item.status} />
        {item.subtitle && (
          <span className="text-muted-foreground block text-sm wrap-anywhere">{item.subtitle}</span>
        )}
      </span>
    </>
  );
}

export function MembershipSaveActions({
  draft,
  onClose,
  selectedLabel,
  addOnly = false,
  children,
}: {
  draft: ReturnType<typeof useMembershipDraft>;
  onClose: () => void;
  selectedLabel?: string;
  addOnly?: boolean;
  children?: ReactNode;
}) {
  const pagesToAdd = addOnly ? new Set(draft.changes.map(change => change.item.id)).size : 0;
  if (draft.discard) {
    return (
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => draft.setDiscard(false)}>
          Keep editing
        </Button>
        <Button type="button" variant="destructive" onClick={onClose}>
          Discard changes
        </Button>
      </div>
    );
  }
  return (
    <div className="bg-background sticky -bottom-6 z-10 -mx-1 -mb-6 space-y-2 px-1 pb-6">
      {draft.failed.length > 0 && (
        <p role="alert" className="max-h-[18dvh] overflow-auto text-sm wrap-anywhere">
          Could not save {draft.failed.join(', ')}.
          {draft.partialSave && ' The other changes were saved.'}
        </p>
      )}
      {!addOnly && draft.changes.length >= COLLECTION_EDIT_LIMIT && (
        <p role="status" className="text-sm">
          Save these {COLLECTION_EDIT_LIMIT} changes before selecting more.
        </p>
      )}
      <div className="border-border/60 flex flex-wrap items-center justify-end gap-2 border-t pt-3">
        {selectedLabel && <span className="mr-auto text-sm font-semibold">{selectedLabel}</span>}
        {children}
        <Button
          type="button"
          disabled={!draft.changes.length || draft.pending}
          onClick={() => void draft.save()}
        >
          {draft.pending
            ? 'Saving…'
            : draft.failed.length
              ? 'Retry save'
              : pagesToAdd
                ? `Add ${pagesToAdd} ${pagesToAdd === 1 ? 'page' : 'pages'}`
                : addOnly
                  ? 'Add'
                  : 'Save'}
        </Button>
      </div>
    </div>
  );
}

export function CollectionPicker({
  user,
  parent,
  title,
  memberCount,
  projectCount,
  pageCount,
  visibility,
  onClose,
}: {
  user: string;
  parent: string;
  title: string;
  memberCount: number;
  projectCount?: number;
  pageCount?: number;
  visibility: CollectionVisibility;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<'project' | 'page'>(visibility.kits ? 'project' : 'page');
  const [history, setHistory] = useState<CollectionHistory>({ archived: false, destashed: false });
  const [book, setBook] = useState<
    (CollectionBook & { query: string; resultsPage: number; tagOnly: boolean }) | null
  >(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 200);
  const draft = useMembershipDraft(user, onClose);
  const selectedCount = Math.max(
    0,
    draft.changes.reduce((total, change) => total + (change.present ? 1 : -1), memberCount)
  );
  function count(craft: typeof kind, initial: number) {
    return Math.max(
      0,
      draft.changes.reduce(
        (total, change) => (change.item.kind !== craft ? total : total + (change.present ? 1 : -1)),
        initial
      )
    );
  }
  const kits = count('project', projectCount ?? 0);
  const pages = count('page', pageCount ?? 0);
  const browsingBooks = kind === 'page' && !book;
  const visibleCraft = kind === 'project' ? visibility.kits : visibility.pages;
  const books = useCollectionBooks(
    user,
    { parent, page, search: debouncedSearch, history },
    browsingBooks && visibleCraft
  );
  const targets = useCollectionTargets(
    user,
    {
      kind,
      page,
      bookId: book?.id,
      tagOnly: book?.tagOnly,
      search: debouncedSearch,
      history,
    },
    !browsingBooks && visibleCraft
  );
  const rows = targets.data?.items ?? [];
  const memberships = useTargetMembership(
    user,
    parent,
    kind,
    !browsingBooks && visibleCraft ? rows.map(item => item.id) : []
  );
  const active = browsingBooks ? books : targets;
  const memberIds = memberships.data ?? [];

  function reset(nextKind: typeof kind, nextBook: CollectionBook | null) {
    setKind(nextKind);
    setBook(
      nextBook && {
        ...nextBook,
        query: search,
        resultsPage: page,
        tagOnly: nextBook.matchingPages > 0,
      }
    );
    const returning = nextKind === 'page' && !nextBook && book;
    setSearch(returning ? returning.query : nextBook?.matchingPages ? search : '');
    setPage(returning ? returning.resultsPage : 1);
  }

  function close() {
    if (draft.pending) return;
    if (draft.discard) draft.setDiscard(false);
    else if (draft.changes.length) draft.setDiscard(true);
    else onClose();
  }

  return (
    <CollectionDialog
      title={draft.discard ? 'Discard changes?' : 'Choose items'}
      description={draft.discard ? undefined : title}
      onClose={close}
    >
      {!draft.discard && (
        <>
          {visibility.kits && visibility.pages && (
            <SegmentedControl<typeof kind>
              ariaLabel="Craft"
              options={[
                { value: 'project', label: 'Kits' },
                { value: 'page', label: 'Coloring pages' },
              ]}
              value={kind}
              buttonClassName="px-1"
              onValueChange={next => reset(next, null)}
            />
          )}
          {book && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => reset('page', null)}>
                <ArrowLeft aria-hidden /> Books
              </Button>
              <span className="text-sm font-semibold">{book.title}</span>
            </div>
          )}
          <Input
            type="search"
            aria-label="Search items"
            placeholder={
              browsingBooks
                ? 'Search books or tags'
                : kind === 'page'
                  ? 'Search pages or tags'
                  : 'Search kits or tags'
            }
            value={search}
            onChange={event => {
              if (book?.tagOnly) setBook({ ...book, tagOnly: false });
              setSearch(event.target.value);
              setPage(1);
            }}
          />
          {!book && (
            <fieldset>
              <legend className="text-sm font-semibold">Include in results</legend>
              <CollectionHistoryFilters
                history={history}
                onChange={next => {
                  setHistory(next);
                  setPage(1);
                }}
              />
            </fieldset>
          )}
          {!visibleCraft ? (
            <p className="text-muted-foreground text-sm">
              Enable this craft in Settings to see its items.
            </p>
          ) : active.isError ? (
            <CollectionLoadError
              label="Could not load items."
              retry={() => void active.refetch()}
            />
          ) : active.isPending || debouncedSearch !== search.trim() ? (
            <p role="status">Loading items…</p>
          ) : !active.data?.items.length ? (
            <p className="text-muted-foreground text-sm">
              {search ? 'No matching items.' : 'There are no items here to choose from.'}
            </p>
          ) : browsingBooks ? (
            <ul className="divide-border/60 divide-y">
              {books.data?.items.map(entry => {
                const selected = new Set(entry.selectedPageIds);
                for (const { item, present } of draft.changes) {
                  if (item.kind !== 'page' || item.bookId !== entry.id) continue;
                  if (present) selected.add(item.id);
                  else selected.delete(item.id);
                }
                return (
                  <li key={entry.id}>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-auto min-h-11 w-full justify-start text-left whitespace-normal"
                      onClick={() => reset('page', entry)}
                    >
                      <span className="h-12 w-10 shrink-0 overflow-hidden rounded-md">
                        <CollectionArtwork item={{ ...entry, kind: 'page' }} />
                      </span>
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        {entry.title}
                        <HistoryLabel status={entry.status} />
                        {entry.matchingPages > 0 && (
                          <span className="text-muted-foreground block text-sm">
                            {entry.matchingPages} matching{' '}
                            {entry.matchingPages === 1 ? 'page' : 'pages'}
                          </span>
                        )}
                        {selected.size > 0 && (
                          <span className="text-primary block text-sm">
                            {selected.size} selected
                          </span>
                        )}
                      </span>
                      <ChevronRight aria-hidden />
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : memberships.isError ? (
            <CollectionLoadError
              label="Could not load current memberships."
              retry={() => void memberships.refetch()}
            />
          ) : memberships.isPending ? (
            <p role="status">Loading memberships…</p>
          ) : (
            <ul className="divide-border/60 divide-y">
              {rows.map(item => {
                const key = memberKey(item);
                const wasPresent = memberIds.includes(item.id);
                const change = draft.changes.find(entry => memberKey(entry.item) === key);
                const checked = change?.present ?? wasPresent;
                return (
                  <li key={key}>
                    <label
                      htmlFor={'member-' + key}
                      className="flex cursor-pointer items-center gap-3 py-2 text-sm"
                    >
                      <CollectionTargetLabel
                        item={
                          book
                            ? {
                                ...item,
                                subtitle: item.subtitle?.startsWith(book.title + ', ')
                                  ? item.subtitle.slice(book.title.length + 2)
                                  : undefined,
                              }
                            : item
                        }
                      />
                      <Checkbox
                        className="size-6"
                        id={'member-' + key}
                        checked={checked}
                        disabled={
                          draft.pending ||
                          (!change && draft.changes.length >= COLLECTION_EDIT_LIMIT)
                        }
                        onCheckedChange={() =>
                          draft.toggle(
                            {
                              parent,
                              item,
                              label: item.subtitle ? `${item.title}, ${item.subtitle}` : item.title,
                              present: !checked,
                            },
                            wasPresent
                          )
                        }
                      />
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <CollectionPager
            page={page}
            totalPages={active.data?.totalPages ?? 1}
            onChange={setPage}
          />
        </>
      )}
      <MembershipSaveActions
        draft={draft}
        selectedLabel={
          projectCount === undefined || pageCount === undefined
            ? `${selectedCount} selected`
            : [
                visibility.kits && `${kits} ${kits === 1 ? 'kit' : 'kits'}`,
                visibility.pages && `${pages} ${pages === 1 ? 'page' : 'pages'}`,
              ]
                .filter(Boolean)
                .join(', ')
        }
        onClose={onClose}
      />
    </CollectionDialog>
  );
}
