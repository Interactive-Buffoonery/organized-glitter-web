import { useId, useRef, useState, type FormEvent } from 'react';
import { FolderPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import useDebounce from '@/hooks/useDebounce';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import {
  useBookMemberships,
  useCollectionShelf,
  useCollectionTargets,
  useItemCollections,
} from '@/hooks/queries/useLibraryCollections';
import { useLibraryCollectionMutation } from '@/hooks/mutations/useLibraryCollectionMutation';
import {
  createLibraryCollection,
  type CollectionTarget,
  type LibraryCollection,
} from '@/services/pocketbase/libraryCollections.service';
import { CollectionDialog, CollectionLoadError, CollectionPager } from './CollectionControls';
import { CollectionArtwork, Mosaic } from './CollectionArtwork';
import { CollectionTargetLabel, MembershipSaveActions } from './CollectionPicker';
import {
  COLLECTION_EDIT_LIMIT,
  COLLECTION_NAME_LIMIT,
  collectionDateRange,
  memberKey,
} from './libraryCollectionModel';
import { pageAdditions } from './pageAdditions';
import { useMembershipDraft } from './useMembershipDraft';

export type ItemCollectionTarget = Pick<CollectionTarget, 'kind' | 'id' | 'title' | 'subtitle'>;
type DialogProps = {
  user: string;
  onClose: () => void;
  onCloseAutoFocus?: (event: Event) => void;
};

type EditorProps = DialogProps & { onSaved?: () => void } & (
    | { item: ItemCollectionTarget; selection?: never }
    | { selection: { bookId: string; pages: { id: string; title: string }[] }; item?: never }
  );

export default function ItemCollectionEditor({
  user,
  item,
  selection,
  onSaved,
  onClose,
  onCloseAutoFocus,
}: EditorProps) {
  const fieldId = useId();
  const [page, setPage] = useState(1);
  const [inline, setInline] = useState(false);
  const [name, setName] = useState('');
  const [inlineError, setInlineError] = useState('');
  const restoreKey = useRef<string | undefined>(undefined);
  const [created, setCreated] = useState<LibraryCollection[]>([]);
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
  const single = useItemCollections(user, item ? { kind: item.kind, id: item.id } : null);
  const bulk = useBookMemberships(user, selection?.bookId);
  const memberships = selection ? bulk : single;
  const draft = useMembershipDraft(user, onSaved ?? onClose);
  const rows = shelf.data?.items ?? [];
  const pinned = page === 1 ? created : [];
  const collections = [
    ...pinned.map(
      entry =>
        rows.find(row => row.id === entry.id) ?? {
          ...entry,
          covers: [],
          projectCount: 0,
          pageCount: 0,
        }
    ),
    ...rows.filter(row => !pinned.some(entry => entry.id === row.id)),
  ];
  const create = useLibraryCollectionMutation<LibraryCollection>();

  async function submitInline(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setInlineError('Enter a collection name.');
      return;
    }
    try {
      restoreKey.current ??= crypto.randomUUID();
      const key = restoreKey.current;
      const collection = await create.mutateAsync(() =>
        createLibraryCollection(
          user,
          { name: trimmed, description: '', start_day: '', end_day: '' },
          key
        )
      );
      setCreated(current => [collection, ...current]);
      if (selection) {
        draft.setAdditions(collection.id, pageAdditions(collection, selection.pages, []));
      } else {
        draft.toggle({ parent: collection.id, item, label: collection.name, present: true }, false);
      }
      setInline(false);
      setName('');
      setInlineError('');
      restoreKey.current = undefined;
      setPage(1);
    } catch {
      setInlineError('Could not create collection. Try again.');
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
      title={
        draft.discard
          ? 'Discard changes?'
          : inline
            ? 'New collection'
            : selection
              ? 'Add to collections'
              : 'Edit collections'
      }
      description={
        draft.discard
          ? undefined
          : selection
            ? `${selection.pages.length} ${selection.pages.length === 1 ? 'page' : 'pages'} selected`
            : [item.title, item.subtitle].filter(Boolean).join(', ')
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
              disabled={create.isPending}
              required
              onChange={event => {
                setName(event.target.value);
                setInlineError('');
              }}
            />
          </label>
          {inlineError && <p role="alert">{inlineError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={create.isPending} onClick={close}>
              Back to collections
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Saving…' : 'Create'}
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
                  {collections.length === 0 && (
                    <p className="text-muted-foreground text-sm">
                      You don’t have any collections yet.
                    </p>
                  )}
                  <ul className="divide-border/60 divide-y">
                    {collections.map(collection => {
                      const additions = selection
                        ? pageAdditions(collection, selection.pages, bulk.data ?? [])
                        : [];
                      const complete = Boolean(selection && additions.length === 0);
                      const before =
                        complete || Boolean(single.data?.some(entry => entry.id === collection.id));
                      const change = draft.changes.find(entry => entry.parent === collection.id);
                      const checked = change?.present ?? before;
                      const total = collection.projectCount + collection.pageCount;
                      const existing = selection ? selection.pages.length - additions.length : 0;
                      const mixed = existing > 0 && !checked;
                      return (
                        <li key={collection.id}>
                          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-2 text-sm">
                            {selection ? (
                              <Mosaic
                                items={collection.covers}
                                className="size-14 shrink-0 rounded-md"
                              />
                            ) : (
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
                            )}
                            <span className="min-w-0 flex-1 wrap-anywhere">
                              <span className="block font-semibold">{collection.name}</span>
                              <span className="text-muted-foreground block">
                                {selection && !complete && (checked || mixed)
                                  ? checked
                                    ? `${selection.pages.length} of ${selection.pages.length} selected`
                                    : `${existing} of ${selection.pages.length} already added`
                                  : `${total} ${total === 1 ? 'item' : 'items'}`}
                              </span>
                              {complete && <span className="block font-medium">Already added</span>}
                              {collection.start_day && (
                                <span className="text-muted-foreground block">
                                  {collectionDateRange(collection)}
                                </span>
                              )}
                            </span>
                            <Checkbox
                              className="data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground size-6"
                              checked={mixed ? 'indeterminate' : checked}
                              disabled={
                                draft.pending ||
                                complete ||
                                (!selection &&
                                  !change &&
                                  draft.changes.length >= COLLECTION_EDIT_LIMIT)
                              }
                              onCheckedChange={() => {
                                if (selection)
                                  draft.setAdditions(collection.id, checked ? [] : additions);
                                else
                                  draft.toggle(
                                    {
                                      parent: collection.id,
                                      item,
                                      label: collection.name,
                                      present: !checked,
                                    },
                                    before
                                  );
                              }}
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
          <MembershipSaveActions draft={draft} onClose={onClose} addOnly={Boolean(selection)}>
            <Button
              type="button"
              variant="outline"
              className="mr-auto"
              disabled={
                draft.pending || (!selection && draft.changes.length >= COLLECTION_EDIT_LIMIT)
              }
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
  const [selected, setSelected] = useState<CollectionTarget[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 200);
  const targets = useCollectionTargets(
    user,
    { kind: 'page', page, bookId: book.id, search: debouncedSearch, history: true },
    !choosing
  );

  if (choosing)
    return (
      <ItemCollectionEditor
        user={user}
        selection={{ bookId: book.id, pages: selected }}
        onSaved={onClose}
        onClose={() => setChoosing(false)}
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
        placeholder="Search pages or tags"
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
              <label
                htmlFor={'collection-page-' + item.id}
                className="hover:bg-secondary flex min-h-11 cursor-pointer items-center gap-3 rounded-md p-2 text-sm"
              >
                <CollectionTargetLabel
                  item={{
                    ...item,
                    subtitle: item.subtitle?.startsWith(book.title + ', ')
                      ? item.subtitle.slice(book.title.length + 2)
                      : undefined,
                  }}
                />
                <Checkbox
                  className="size-6"
                  id={'collection-page-' + item.id}
                  checked={selected.some(page => page.id === item.id)}
                  onCheckedChange={checked =>
                    setSelected(current =>
                      checked ? [...current, item] : current.filter(page => page.id !== item.id)
                    )
                  }
                />
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">
          {search ? 'No matching pages.' : 'This book has no pages.'}
        </p>
      )}
      <CollectionPager page={page} totalPages={targets.data?.totalPages ?? 1} onChange={setPage} />
      <div className="bg-background sticky -bottom-6 -mb-6 flex flex-wrap items-center justify-between gap-2 py-4">
        <span>{selected.length} selected</span>
        <Button type="button" disabled={!selected.length} onClick={() => setChoosing(true)}>
          Add to collections
        </Button>
      </div>
    </CollectionDialog>
  );
}
