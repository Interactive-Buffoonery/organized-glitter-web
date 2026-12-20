import { describe, expect, it } from 'vitest';
import {
  changeJournalCollections,
  effectiveJournalDates,
  readJournalUrl,
  resolveJournalSuggestion,
  writeJournalUrl,
} from './notesJournalUrl';

const collection = {
  id: 'spring',
  user: 'owner',
  name: 'Spring',
  description: '',
  start_day: '2027-04-01',
  end_day: '2027-04-30',
  restore_key: '',
};

describe('Notes journal URL', () => {
  it.each([
    ['collection=spring&suggest=spring', '2027-04-01', null],
    ['collection=spring&from=2027-04-02&to=2027-04-30&suggest=spring', '2027-04-02', '2027-04-02'],
    ['collection=spring&from=2027-04-01&to=2027-04-30', '2027-04-01', '2027-04-01'],
  ])('keeps only manual dates after adding a collection (%s)', (url, before, after) => {
    const opened = resolveJournalSuggestion(readJournalUrl(new URLSearchParams(url)), [collection]);
    expect(opened.dates?.from).toBe(before);
    const edited = changeJournalCollections(opened, ['spring', 'winter']);
    expect(edited.dates?.from ?? null).toBe(after);
  });

  it('preserves an explicitly empty selection and an independent status exclusion', () => {
    const params = new URLSearchParams('collection=&destashed=hide&view=grid');
    const state = readJournalUrl(params);
    expect(state.collections).toStrictEqual([]);
    expect(state.includeArchived).toBe(true);
    expect(state.includeDestashed).toBe(false);
    expect(writeJournalUrl(params, state).toString()).toBe('view=grid&collection=&destashed=hide');
  });

  it.each([
    ['year=2027', { from: '2027-01-01', to: '2027-12-31' }],
    ['from=2027-01-01&to=2027-12-31&year=2026', { from: '2027-01-01', to: '2027-12-31' }],
    ['from=2027-02-30&to=2027-03-01', null],
    ['from=March+9&to=2027-03-10', null],
    ['from=2027-03-14T00%3A00%3A00-05%3A00&to=2027-03-14', null],
    ['from=2027-03-14&to=2027-03-14', { from: '2027-03-14', to: '2027-03-14' }],
  ])('uses paired calendar bounds for %s', (url, bounds) => {
    expect(effectiveJournalDates(readJournalUrl(new URLSearchParams(url)))).toStrictEqual(bounds);
  });
});
