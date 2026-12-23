import { useId, useRef, useState, type FormEvent } from 'react';
import { FolderPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import useDebounce from '@/hooks/useDebounce';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import {
  useCollectionShelf,
  useCollectionTargets,
  useItemCollections,
} from '@/hooks/queries/useLibraryCollections';
import { useLibraryCollectionMutation } from '@/hooks/mutations/useLibraryCollectionMutation';
import {
  createLibraryCollection,
  saveLibraryMembership,
  type CollectionTarget,
  type LibraryCollection,
} from '@/services/pocketbase/libraryCollections.service';
import { CollectionDialog, CollectionLoadError, CollectionPager } from './CollectionControls';
import { CollectionArtwork } from './CollectionArtwork';
import { CollectionTargetLabel, MembershipSaveActions } from './CollectionPicker';
import {
  COLLECTION_EDIT_LIMIT,
  COLLECTION_NAME_LIMIT,
  collectionDateRange,
  memberKey,
} from './libraryCollectionModel';
import { useMembershipDraft } from './useMembershipDraft';

export type ItemCollectionTarget = Pick<CollectionTarget, 'kind' | 'id' | 'title' | 'subtitle'>;
type DialogProps = {
  user: string;
  onClose: () => void;
  onCloseAutoFocus?: (event: Event) => void;
};

export default function ItemCollectionEditor({
  user,
  item,
  onClose,
  onCloseAutoFocus,
}: DialogProps & { item: ItemCollectionTarget }) {
  const fieldId = useId();
  const [page, setPage] = useState(1);
  const [inline, setInline] = useState(false);
  const [name, setName] = useState('');
  const [inlineError, setInlineError] = useState('');
  const restoreKey = useRef<string | undefined>(undefined);
  const created = useRef<LibraryCollection | undefined>(undefined);
  const verticals = useEnabledVerticals(user);
  const shelf = useCollectionShelf(
    user,
    page,
    '',
    {
      kits: !verticals.isLoading && verticals.diamond_painting,
      pages: !verticals.isLoading && verticals.coloring_books,
      history: false,
    },
    !verticals.isLoading
  );
  const memberships = useItemCollections(user, { kind: item.kind, id: item.id });
  const draft = useMembershipDraft(user, onClose);
  const currentMemberships = memberships.data ?? [];
  const create = useLibraryCollectionMutation<LibraryCollection>();

  async function submitInline(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setInlineError('Enter a collection name.');
      return;
    }
    try {
      const collection = await create.mutateAsync(async () => {
        restoreKey.current ??= crypto.randomUUID();
        created.current ??= await createLibraryCollection(
          user,
          {
            name: trimmed,
            description: '',
            start_day: '',
            end_day: '',
          },
          restoreKey.current
        );
        const remaining = await saveLibraryMembership(user, [
          {
            parent: created.current.id,
            item,
            label: item.title,
            present: true,
          },
        ]);
        if (remaining.length) throw new Error('Membership was not saved');
        return created.current;
      });
      setInline(false);
      setName('');
      setInlineError('');
      restoreKey.current = undefined;
      created.current = undefined;
      setPage(1);
      void memberships.refetch();
      if (!draft.changes.length) onClose();
      else
        draft.toggle({ parent: collection.id, item, label: collection.name, present: true }, true);
    } catch {
      setInlineError(
        created.current
          ? 'Collection created. Could not add this item. Try again.'
          : 'Could not create collection. Try again.'
      );
    }
  }

  function close() {
    if (draft.pending || create.isPending) return;
    if (inline) setInline(false);
    else if (draft.discard) draft.setDiscard(false);
    else if (draft.changes.length) draft.setDiscard(true);
    else onClose();
  }

  return (
    <CollectionDialog
      title={draft.discard ? 'Discard changes?' : inline ? 'New collection' : 'Add to collection'}
      description={
        draft.discard ? undefined : [item.title, item.subtitle].filter(Boolean).join(', ')
      }
      onClose={close}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      {inline ? (
        <form className="grid gap-4" onSubmit={event => void submitInline(event)}>
          <label htmlFor={fieldId} className="grid gap-1.5 text-sm font-medium">
            Collection name
            <Input
              id={fieldId}
              value={name}
              maxLength={COLLECTION_NAME_LIMIT}
              disabled={create.isPending || Boolean(created.current)}
              required
              onChange={event => setName(event.target.value)}
            />
          </label>
          {inlineError && <p role="alert">{inlineError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={create.isPending} onClick={close}>
              Back to collections
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Saving…' : 'Create and add'}
            </Button>
          </div>
        </form>
      ) : (
        <>
          {!draft.discard && (
            <>
              {shelf.isError || memberships.isError ? (
                <CollectionLoadError
                  label="Could not load collections."
                  retry={() => {
                    void shelf.refetch();
                    void memberships.refetch();
                  }}
                />
              ) : shelf.isPending || memberships.isPending ? (
                <p role="status">Loading collections…</p>
              ) : (
                <>
                  {shelf.data.items.length === 0 && (
                    <p className="text-muted-foreground text-sm">
                      You don’t have any collections yet.
                    </p>
                  )}
                  <ul className="divide-border/60 divide-y">
                    {shelf.data.items.map(collection => {
                      const before = currentMemberships.some(entry => entry.id === collection.id);
                      const change = draft.changes.find(entry => entry.parent === collection.id);
                      const checked = change?.present ?? before;
                      const total = collection.projectCount + collection.pageCount;
                      return (
                        <li key={collection.id}>
                          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-2 text-sm">
                            <span className="bg-secondary flex size-10 shrink-0 overflow-hidden rounded-md">
                              {collection.covers.length ? (
                                collection.covers.slice(0, 2).map(cover => (
                                  <span key={memberKey(cover)} className="min-w-0 flex-1">
                                    <CollectionArtwork item={cover} />
                                  </span>
                                ))
                              ) : (
                                <FolderPlus
                                  className="text-muted-foreground m-auto size-4"
                                  aria-hidden
                                />
                              )}
                            </span>
                            <span className="min-w-0 flex-1 wrap-anywhere">
                              <span className="block font-semibold">{collection.name}</span>
                              <span className="text-muted-foreground block">
                                {total} {total === 1 ? 'item' : 'items'}
                              </span>
                              {collection.start_day && (
                                <span className="text-muted-foreground block">
                                  {collectionDateRange(collection)}
                                </span>
                              )}
                            </span>
                            <Checkbox
                              checked={checked}
                              disabled={
                                draft.pending ||
                                (!change && draft.changes.length >= COLLECTION_EDIT_LIMIT)
                              }
                              onCheckedChange={() =>
                                draft.toggle(
                                  {
                                    parent: collection.id,
                                    item,
                                    label: collection.name,
                                    present: !checked,
                                  },
                                  before
                                )
                              }
                            />
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                  <CollectionPager
                    page={page}
                    totalPages={shelf.data.totalPages}
                    onChange={setPage}
                  />
                </>
              )}
            </>
          )}
          <MembershipSaveActions draft={draft} onClose={onClose}>
            <Button
              type="button"
              variant="outline"
              className="mr-auto"
              disabled={draft.pending}
              onClick={() => setInline(true)}
            >
              <FolderPlus aria-hidden /> New collection
            </Button>
          </MembershipSaveActions>
        </>
      )}
    </CollectionDialog>
  );
}

export function BookCollectionEditor({
  user,
  book,
  onClose,
  onCloseAutoFocus,
}: DialogProps & { book: { id: string; title: string } }) {
  const [selected, setSelected] = useState<CollectionTarget | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 200);
  const targets = useCollectionTargets(
    user,
    { kind: 'page', page, bookId: book.id, search: debouncedSearch, history: true },
    !selected
  );

  if (selected)
    return (
      <ItemCollectionEditor
        user={user}
        item={selected}
        onClose={() => setSelected(null)}
        onCloseAutoFocus={event => event.preventDefault()}
      />
    );

  return (
    <CollectionDialog
      title="Add pages to collection"
      description={book.title}
      onClose={onClose}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <Input
        type="search"
        aria-label="Search pages"
        placeholder="Search pages"
        value={search}
        onChange={event => {
          setSearch(event.target.value);
          setPage(1);
        }}
      />
      {targets.isError ? (
        <CollectionLoadError label="Could not load pages." retry={() => void targets.refetch()} />
      ) : targets.isPending || search.trim() !== debouncedSearch ? (
        <p role="status">Loading pages…</p>
      ) : targets.data.items.length ? (
        <ul className="divide-border/60 divide-y">
          {targets.data.items.map(item => (
            <li key={memberKey(item)}>
              <button
                type="button"
                className="hover:bg-secondary focus-visible:ring-ring flex w-full items-center gap-3 rounded-md p-2 text-left focus-visible:ring-2"
                onClick={() => setSelected(item)}
              >
                <CollectionTargetLabel item={item} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">
          {search ? 'No matching pages.' : 'This book has no pages.'}
        </p>
      )}
      <CollectionPager page={page} totalPages={targets.data?.totalPages ?? 1} onChange={setPage} />
    </CollectionDialog>
  );
}
