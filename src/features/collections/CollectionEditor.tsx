import { CollectionRules } from './CollectionRules';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useLibraryCollectionMutation } from '@/hooks/mutations/useLibraryCollectionMutation';
import {
  createLibraryCollection,
  deleteLibraryCollection,
  updateLibraryCollection,
  type CollectionMetadata,
  type LibraryCollection,
} from '@/services/pocketbase/libraryCollections.service';
import {
  COLLECTION_DESCRIPTION_LIMIT,
  COLLECTION_NAME_LIMIT,
  isCivilDay,
  validateCollectionDates,
} from './libraryCollectionModel';
import { CollectionDialog } from './CollectionControls';

const blank: CollectionMetadata = {
  name: '',
  description: '',
  start_day: '',
  end_day: '',
  auto_project_tag: '',
  auto_page_tag: '',
};

export function CollectionEditor({
  user,
  collection: initialCollection,
  onClose,
  onSave,
  onDelete,
}: {
  user: string;
  collection?: LibraryCollection;
  onClose: () => void;
  onSave: (collection: LibraryCollection) => void;
  onDelete: () => void;
}) {
  const id = useId();
  const [collection] = useState(initialCollection);
  const [draft, setDraft] = useState<CollectionMetadata>(collection ?? blank);
  const [showDates, setShowDates] = useState(Boolean(collection?.start_day || collection?.end_day));
  const [mode, setMode] = useState<'edit' | 'delete' | 'discard'>('edit');
  const [error, setError] = useState('');
  const startRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);
  const [dateError, setDateError] = useState<{ field: 'start' | 'end'; message: string } | null>(
    null
  );
  const restoreKey = useRef<string | undefined>(undefined);
  const save = useLibraryCollectionMutation<LibraryCollection>();
  const remove = useLibraryCollectionMutation<boolean>();
  const current = collection ?? blank;
  const edited = (Object.keys(blank) as (keyof CollectionMetadata)[]).filter(
    field => current[field] !== draft[field]
  );

  function change(field: keyof CollectionMetadata, value: string) {
    setDraft(previous => ({ ...previous, [field]: value }));
    if (field === 'start_day' || field === 'end_day') setDateError(null);
    setError('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const values = { ...draft, name: draft.name.trim(), description: draft.description.trim() };
    if (!values.name) {
      setError('Enter a collection name.');
      return;
    }
    const validation = validateCollectionDates(values.start_day, values.end_day);
    if (validation) {
      const field =
        !values.start_day || (values.end_day && !isCivilDay(values.start_day)) ? 'start' : 'end';
      const message = !values.start_day
        ? 'Enter a start date or remove both dates.'
        : !values.end_day
          ? 'Enter an end date or remove both dates.'
          : validation;
      setDateError({ field, message });
      const input = field === 'start' ? startRef : endRef;
      input.current?.focus();
      return;
    }
    try {
      const result = await save.mutateAsync(() => {
        if (collection) {
          const patch: Partial<CollectionMetadata> = {};
          for (const field of edited) patch[field] = values[field];
          return updateLibraryCollection(user, collection, patch);
        }
        restoreKey.current ??= crypto.randomUUID();
        return createLibraryCollection(user, values, restoreKey.current);
      });
      onSave(result);
    } catch (failure) {
      setError(
        failure instanceof Error && failure.message.startsWith('This collection changed.')
          ? failure.message
          : 'Could not save collection. Try again.'
      );
    }
  }

  async function confirmDelete() {
    if (!collection) return;
    try {
      await remove.mutateAsync(async () => {
        await deleteLibraryCollection(user, collection.id);
        return true;
      });
      onDelete();
    } catch {
      setError('Could not delete collection. Try again.');
    }
  }

  function close() {
    if (save.isPending || remove.isPending) return;
    if (mode !== 'edit') {
      setMode('edit');
      setError('');
    } else if (edited.length) {
      setMode('discard');
    } else {
      onClose();
    }
  }

  return (
    <CollectionDialog
      title={
        mode === 'delete'
          ? 'Delete collection?'
          : mode === 'discard'
            ? 'Discard changes?'
            : collection
              ? 'Edit collection'
              : 'New collection'
      }
      onClose={close}
    >
      {mode === 'delete' && collection ? (
        <>
          <p>
            {collection.name} will be removed. All your kits, pages, photos and notes will stay in
            your Library.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={close} disabled={remove.isPending}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void confirmDelete()}
              disabled={remove.isPending}
            >
              {remove.isPending ? 'Deleting…' : 'Delete collection'}
            </Button>
          </div>
        </>
      ) : mode === 'discard' ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={close}>
            Keep editing
          </Button>
          <Button type="button" variant="destructive" onClick={onClose}>
            Discard changes
          </Button>
        </div>
      ) : (
        <form onSubmit={event => void submit(event)} className="grid gap-4">
          <fieldset disabled={save.isPending} className="grid gap-4">
            <label htmlFor={id + '-name'} className="grid gap-1.5 text-sm font-medium">
              Name
              <Input
                id={id + '-name'}
                value={draft.name}
                maxLength={COLLECTION_NAME_LIMIT}
                required
                onChange={event => change('name', event.target.value)}
              />
            </label>
            <label htmlFor={id + '-description'} className="grid gap-1.5 text-sm font-medium">
              Description (optional)
              <Textarea
                id={id + '-description'}
                value={draft.description}
                maxLength={COLLECTION_DESCRIPTION_LIMIT}
                onChange={event => change('description', event.target.value)}
              />
            </label>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Dates (optional)</h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={showDates ? 'Remove dates' : 'Add dates'}
                onClick={() => {
                  if (showDates) {
                    setDraft(previous => ({ ...previous, start_day: '', end_day: '' }));
                    setDateError(null);
                    setError('');
                  }
                  setShowDates(!showDates);
                }}
              >
                {showDates ? 'Remove' : 'Add dates'}
              </Button>
            </div>
            {showDates && (
              <div className="grid gap-3 sm:grid-cols-2">
                {(['start', 'end'] as const).map(field => {
                  const invalid = dateError?.field === field;
                  const fieldId = `${id}-${field}`;
                  const key = `${field}_day` as const;
                  return (
                    <div
                      key={field}
                      className="grid min-w-0 content-start gap-1.5 text-sm font-medium"
                    >
                      <label htmlFor={fieldId}>
                        {field === 'start' ? 'Start date' : 'End date'}
                      </label>
                      <DateField
                        id={fieldId}
                        ref={field === 'start' ? startRef : endRef}
                        value={draft[key]}
                        onChange={value => change(key, value)}
                        calendarLabel={`${field} date`}
                        aria-invalid={invalid}
                        aria-describedby={invalid ? fieldId + '-error' : undefined}
                      />
                      {invalid && (
                        <p id={fieldId + '-error'} role="alert" className="text-destructive-text">
                          {dateError.message}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </fieldset>
          <CollectionRules user={user} collection={collection} draft={draft} change={change} />
          {error && <p role="alert">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={close} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending || !edited.length}>
              {save.isPending ? 'Saving…' : collection ? 'Save changes' : 'Create collection'}
            </Button>
          </div>
          {collection && (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive justify-self-start"
              disabled={save.isPending}
              onClick={() => {
                setError('');
                setMode('delete');
              }}
            >
              <Trash2 aria-hidden /> Delete collection
            </Button>
          )}
        </form>
      )}
    </CollectionDialog>
  );
}
