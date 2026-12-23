import type { CraftCollection } from '@/features/collections/types';
import { parseDateOnlyAsLocalDate } from '@/utils/date/timezoneUtils';
import type { NoteDayRange } from '@/services/pocketbase/base/noteFeedScope';

export interface NotesJournalUrl {
  collections: string[] | null;
  dates: NoteDayRange | null;
  year: string;
  suggest: string | null;
  includeArchived: boolean;
  includeDestashed: boolean;
}

export function journalDayRange(from: string, to: string): NoteDayRange | null {
  return parseDateOnlyAsLocalDate(from) && parseDateOnlyAsLocalDate(to) && from <= to
    ? { from, to }
    : null;
}

export function readJournalUrl(params: URLSearchParams): NotesJournalUrl {
  const ids = params.getAll('collection');
  const dates = journalDayRange(params.get('from') ?? '', params.get('to') ?? '');
  const year = params.get('year') ?? '';
  return {
    collections: !ids.length
      ? null
      : ids.length === 1 && ids[0] === ''
        ? []
        : [...new Set(ids)].sort(),
    dates,
    year: !dates && /^[1-9]\d{3}$/.test(year) ? year : 'all',
    suggest: params.get('suggest') || null,
    includeArchived: params.get('archived') !== 'hide',
    includeDestashed: params.get('destashed') !== 'hide',
  };
}

export function writeJournalUrl(params: URLSearchParams, state: NotesJournalUrl) {
  const next = new URLSearchParams(params);
  for (const key of ['collection', 'from', 'to', 'year', 'suggest', 'archived', 'destashed']) {
    next.delete(key);
  }
  if (state.collections) {
    for (const id of state.collections.length ? state.collections : [''])
      next.append('collection', id);
  }
  if (state.dates) {
    next.set('from', state.dates.from);
    next.set('to', state.dates.to);
  } else if (state.year !== 'all') {
    next.set('year', state.year);
  }
  if (state.suggest) next.set('suggest', state.suggest);
  if (!state.includeArchived) next.set('archived', 'hide');
  if (!state.includeDestashed) next.set('destashed', 'hide');
  return next;
}

export function effectiveJournalDates({ dates, year }: NotesJournalUrl): NoteDayRange | null {
  return dates ?? (year === 'all' ? null : { from: `${year}-01-01`, to: `${year}-12-31` });
}

export function changeJournalCollections(state: NotesJournalUrl, collections: string[] | null) {
  if (JSON.stringify(state.collections) === JSON.stringify(collections)) return state;
  return { ...state, collections, dates: state.suggest ? null : state.dates, suggest: null };
}

export function resolveJournalSuggestion(
  state: NotesJournalUrl,
  collections: CraftCollection[]
): NotesJournalUrl {
  if (!state.suggest) return state;
  const origin =
    collections.length === 1 && collections[0].id === state.suggest ? collections[0] : null;
  const suggested = origin && journalDayRange(origin.start_day, origin.end_day);
  if (!state.dates && state.year === 'all' && suggested) return { ...state, dates: suggested };
  if (suggested && state.dates?.from === suggested.from && state.dates.to === suggested.to)
    return state;
  return { ...state, suggest: null };
}
