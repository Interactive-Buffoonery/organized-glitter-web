import { describe, expect, it } from 'vitest';

import { blanksToFill, planGemsFlowImport, type GemsFlowKitMatch } from '../match';
import type { GemsFlowKit } from '../reader';

// All fixture data is invented.
const gemsflow = (overrides: Partial<GemsFlowKit> = {}): GemsFlowKit => ({
  itemId: 'gf1',
  sourceId: 'p1',
  title: 'Little Fox Mini',
  status: 'progress',
  tags: ['fox', 'mini'],
  company: 'Fernway Kits',
  price: 12,
  currency: 'USD',
  rating: 5,
  notes: 'Bought at the fair',
  ...overrides,
});

describe('blanksToFill', () => {
  it('fills only what the library kit left blank', () => {
    const kit = gemsflow({
      width: 30,
      shippingCost: 0,
      artist: 'R. Vale',
      dateStarted: '2026-01-02',
    });
    const library = {
      id: 'lib1',
      title: 'Little Fox Mini',
      company: 'Fernway Kits',
      price: 0,
      rating: 0,
      notes: '  ',
      tags: [],
      width: 25,
      artist: '',
      dateStarted: null,
    };
    expect(blanksToFill(kit, library)).toStrictEqual({
      shippingCost: 0,
      rating: 5,
      notes: 'Bought at the fair',
      tags: ['fox', 'mini'],
      artist: 'R. Vale',
      dateStarted: '2026-01-02',
    });
  });

  it.each([
    ['another currency', { currency: 'EUR' }, {}],
    ['an amount with no currency', { tax: 2 }, { price: 12 }],
    ['the same currency', { currency: 'USD' }, { price: 12 }],
    ['no money', {}, { price: 12, currency: 'USD' }],
  ])('keeps money consistent when the library kit has %s', (_, money, patch) => {
    const kit = gemsflow({ tags: [], company: undefined, rating: undefined, notes: '' });
    expect(blanksToFill(kit, { id: 'lib1', ...money })).toStrictEqual(patch);
  });
});

describe('planGemsFlowImport', () => {
  const fresh = gemsflow({ itemId: 'new1' });
  const matched = gemsflow({ itemId: 'match1' });
  const unchanged = gemsflow({ itemId: 'match2' });
  const imported = gemsflow({ itemId: 'done1' });
  const library = [
    { id: 'lib1', title: 'Little Fox Mini' },
    { id: 'lib2', ...unchanged },
    { id: 'lib3' },
  ];
  const matches: GemsFlowKitMatch[] = [
    { kit: fresh, kind: 'new' },
    { kit: matched, kind: 'match', libraryId: 'lib1' },
    { kit: unchanged, kind: 'match', libraryId: 'lib2' },
    { kit: imported, kind: 'imported', libraryId: 'lib3' },
  ];

  it('creates new kits, fills matches and never repeats an imported kit', () => {
    expect(planGemsFlowImport(matches, library)).toStrictEqual({
      counts: { new: 1, match: 2, imported: 1 },
      create: [fresh],
      fill: [{ kit: matched, libraryId: 'lib1', patch: blanksToFill(matched, library[0]) }],
      canImport: true,
    });
  });

  it('follows each choice and lets nothing import an imported kit again', () => {
    const choices = new Map([
      ['new1', 'skip'],
      ['match1', 'new'],
      ['match2', 'skip'],
      ['done1', 'new'],
    ] as const);
    expect(planGemsFlowImport(matches, library, choices)).toMatchObject({
      create: [matched],
      fill: [],
      canImport: true,
    });
    expect(
      planGemsFlowImport(matches, library, new Map([...choices, ['match1', 'skip']]))
    ).toMatchObject({ create: [], fill: [], canImport: false });
  });
});
