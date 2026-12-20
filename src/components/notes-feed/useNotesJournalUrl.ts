import { useCallback, useEffect, useMemo } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import type { useCollectionScope } from '@/hooks/queries/useCollectionScope';
import {
  changeJournalCollections,
  effectiveJournalDates,
  readJournalUrl,
  resolveJournalSuggestion,
  writeJournalUrl,
  type NotesJournalUrl,
} from './notesJournalUrl';

const DEFAULT_JOURNAL = readJournalUrl(new URLSearchParams());
const NO_COLLECTIONS: ReturnType<typeof useCollectionScope>['collections'] = [];

export function useNotesJournalUrl(lookup?: ReturnType<typeof useCollectionScope>) {
  const enabled = !!lookup;
  const [params, setParams] = useSearchParams();
  const { state: routerState } = useLocation();
  const fromCollection = (routerState as { fromCollection?: unknown } | null)?.fromCollection;
  const origin =
    enabled && typeof fromCollection === 'string' && /^[a-zA-Z0-9]{15}$/.test(fromCollection)
      ? `/collections/${fromCollection}`
      : null;
  const urlState = useMemo(
    () => (enabled ? readJournalUrl(params) : DEFAULT_JOURNAL),
    [enabled, params]
  );
  const disabledSelection = !enabled && params.has('collection');
  const { collections = NO_COLLECTIONS, isError, isPending } = lookup ?? {};
  const selection = urlState.collections;
  const ready =
    selection === null ||
    selection.length === 0 ||
    (!isPending &&
      !isError &&
      selection.every(id => collections.some(collection => collection.id === id)));
  const journal = ready ? resolveJournalSuggestion(urlState, collections) : urlState;

  const write = useCallback(
    (next: NotesJournalUrl) => {
      setParams(writeJournalUrl(params, next), {
        replace: true,
        state: routerState,
        preventScrollReset: true,
      });
    },
    [params, routerState, setParams]
  );

  useEffect(() => {
    if (enabled && ready && journal !== urlState) write(journal);
  }, [enabled, journal, ready, urlState, write]);

  return {
    enabled,
    origin,
    ...journal,
    datesForQuery: effectiveJournalDates(journal),
    suggestedName: journal.suggest
      ? collections.find(collection => collection.id === journal.suggest)?.name
      : undefined,
    ready: ready && !disabledSelection,
    error: disabledSelection || (selection !== null && selection.length > 0 && isError),
    validate: selection?.length ? lookup?.refetch : undefined,
    set: (changes: Partial<NotesJournalUrl>) => write({ ...journal, ...changes }),
    setCollections: (ids: string[] | null) => {
      const sorted = ids && [...new Set(ids)].sort();
      const next = changeJournalCollections(journal, sorted);
      if (next !== journal) write(next);
    },
    clear: () => write(DEFAULT_JOURNAL),
  };
}
