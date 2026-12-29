import { describe, expect, it } from 'vitest';
import {
  collectionDateRange,
  collectionCovers,
  updateMembershipDraft,
  validateCollectionDates,
} from './libraryCollectionModel';

describe('collection membership draft', () => {
  it('keeps edits for a kit and an exact page independent across picker results', () => {
    const project = { kind: 'project', id: 'shared' } as const;
    const page = { kind: 'page', id: 'shared' } as const;
    const removedKit = { parent: 'set', item: project, label: 'Kit', present: false };
    const addedPage = { parent: 'set', item: page, label: 'Book, Page 19', present: true };
    const first = updateMembershipDraft([], removedKit, true);
    const second = updateMembershipDraft(first, addedPage, false);
    expect(updateMembershipDraft(second, { ...removedKit, present: true }, true)).toStrictEqual([
      addedPage,
    ]);
  });
});

describe('collection dates', () => {
  it('shows the month and year only once for a range within a month', () => {
    expect(collectionDateRange({ start_day: '2027-04-01', end_day: '2027-04-30' })).toBe(
      'Apr 1–30, 2027'
    );
  });

  it.each([
    ['', '', null],
    ['2028-02-29', '2028-02-29', null],
    ['2027-02-01', '', 'Enter both dates or leave both blank.'],
    ['2027-02-29', '2027-03-01', 'Enter valid dates in YYYY-MM-DD format.'],
    ['2027-03-01', '2027-02-15', 'End date must be on or after the start date.'],
  ])('validates a civil day range from %s to %s', (start, end, expected) => {
    expect(validateCollectionDates(start, end)).toBe(expected);
  });
});

it('reserves the last tile for page artwork when four kits have photos', () => {
  const kits = ['a', 'b', 'c', 'd'].map(id => ({ id, image: id }));
  const pages = [
    { id: 'blank', image: '' },
    { id: 'drawing', image: 'drawing' },
  ];
  expect(collectionCovers(kits, pages).map(item => item.id)).toStrictEqual([
    'a',
    'b',
    'c',
    'drawing',
  ]);
  expect(collectionCovers(kits, [pages[0]]).map(item => item.id)).toStrictEqual([
    'a',
    'b',
    'c',
    'd',
  ]);
});
