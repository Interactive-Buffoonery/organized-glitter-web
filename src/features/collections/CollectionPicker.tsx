import { useState, type ReactNode } from 'react';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import useDebounce from '@/hooks/useDebounce';
import {
  useCollectionBooks,
  useCollectionTargets,
  useTargetMembership,
} from '@/hooks/queries/useLibraryCollections';
import type {
  CollectionBook,
  CollectionTarget,
  CollectionVisibility,
} from '@/services/pocketbase/libraryCollections.service';
import { CollectionArtwork } from './CollectionArtwork';
import { CollectionDialog, CollectionLoadError, CollectionPager } from './CollectionControls';
import { COLLECTION_EDIT_LIMIT, memberKey } from './libraryCollectionModel';
import { useMembershipDraft } from './useMembershipDraft';

export function CollectionTargetLabel({ item }: { item: CollectionTarget }) {
  return (
    <>
      <span className="size-12 shrink-0 overflow-hidden rounded-md">
        <CollectionArtwork item={item} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold wrap-anywhere">{item.title}</span>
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
  children,
}: {
  draft: ReturnType<typeof useMembershipDraft>;
  onClose: () => void;
  selectedLabel?: string;
  children?: ReactNode;
}) {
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
    <>
      {draft.failed.length > 0 && (
        <p role="alert" className="text-sm">
          Could not save {draft.failed.join(', ')}.
          {draft.partialSave && ' The other changes were saved.'}
        </p>
      )}
      {draft.changes.length >= COLLECTION_EDIT_LIMIT && (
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
          {draft.pending ? 'Saving…' : draft.failed.length ? 'Retry save' : 'Save'}
        </Button>
      </div>
    </>
  );
}

export function CollectionPicker({
  user,
  parent,
  title,
  memberCount,
  visibility,
  onClose,
}: {
  user: string;
  parent: string;
  title: string;
  memberCount: number;
  visibility: CollectionVisibility;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<'project' | 'page'>(visibility.kits ? 'project' : 'page');
  const [history, setHistory] = useState(visibility.history);
  const [book, setBook] = useState<CollectionBook | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 200);
  const draft = useMembershipDraft(user, onClose);
  const selectedCount = Math.max(
    0,
    draft.changes.reduce((total, change) => total + (change.present ? 1 : -1), memberCount)
  );
  const browsingBooks = kind === 'page' && !book;
  const visibleCraft = kind === 'project' ? visibility.kits : visibility.pages;
  const books = useCollectionBooks(
    user,
    { page, search: debouncedSearch, history },
    browsingBooks && visibleCraft
  );
  const targets = useCollectionTargets(
    user,
    { kind, page, bookId: book?.id, search: debouncedSearch, history },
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
    setBook(nextBook);
    setSearch('');
    setPage(1);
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
            <div role="group" aria-label="Craft" className="flex gap-2">
              <Button
                type="button"
                variant={kind === 'project' ? 'secondary' : 'ghost'}
                aria-pressed={kind === 'project'}
                onClick={() => reset('project', null)}
              >
                Kits
              </Button>
              <Button
                type="button"
                variant={kind === 'page' ? 'secondary' : 'ghost'}
                aria-pressed={kind === 'page'}
                onClick={() => reset('page', null)}
              >
                Pages
              </Button>
            </div>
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
                ? 'Search books'
                : kind === 'page'
                  ? 'Search this book’s pages'
                  : 'Search kits'
            }
            value={search}
            onChange={event => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-self-start"
            aria-pressed={history}
            onClick={() => {
              setHistory(value => !value);
              setPage(1);
            }}
          >
            {history ? 'Hide archived and destashed' : 'Show archived and destashed'}
          </Button>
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
              {books.data?.items.map(entry => (
                <li key={entry.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full justify-start text-left whitespace-normal"
                    onClick={() => reset('page', entry)}
                  >
                    <BookOpen aria-hidden /> {entry.title}
                  </Button>
                </li>
              ))}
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
                      <CollectionTargetLabel item={item} />
                      <Checkbox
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
        selectedLabel={`${selectedCount} selected`}
        onClose={onClose}
      />
    </CollectionDialog>
  );
}
