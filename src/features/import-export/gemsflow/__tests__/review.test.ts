import { describe, expect, it } from 'vitest';

import {
  blanksToFill,
  matchGemsFlowKits,
  planGemsFlowImport,
  type GemsFlowKitMatch,
} from '../match';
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
      related: new Map(),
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

describe('reviewing related records', () => {
  const kit = gemsflow();
  const target = {
    ...kit,
    id: 'local',
    hasCover: true,
    hasTimeEntries: false,
    hasKitColors: false,
  };
  const parent = { kitItemId: kit.itemId };
  const photos = [
    { ...parent, itemId: 'cover', kind: 'cover' as const, path: 'cover.jpg' },
    { ...parent, itemId: 'progress', kind: 'progress' as const, path: 'progress.jpg' },
  ];
  const timeEntries = [{ ...parent, itemId: 'session', minutes: 20 }];
  const kitColors = [{ ...parent, itemId: 'color', code: '310' }];
  const related = { photos, timeEntries, kitColors };

  it('includes photo, time and chart work even when no kit fields are blank', () => {
    const matches = matchGemsFlowKits([kit], 'account', [target]);
    const plan = planGemsFlowImport(matches, [target], undefined, related);
    expect(plan.fill).toMatchObject([{ libraryId: 'local', patch: {} }]);
    expect(plan.related.get(kit.itemId)).toEqual({ photos: [photos[1]], timeEntries, kitColors });
    expect(plan.canImport).toBe(true);
    const populated = { ...target, hasTimeEntries: true, hasKitColors: true };
    expect(
      planGemsFlowImport(matches, [populated], undefined, related).related.get(kit.itemId)
    ).toEqual({
      photos: [photos[1]],
      timeEntries: [],
      kitColors: [],
    });
    expect(
      planGemsFlowImport(matches, [populated], undefined, { ...related, photos: [photos[0]] })
        .canImport
    ).toBe(false);
    expect(
      planGemsFlowImport(matches, [target], new Map([[kit.itemId, 'skip']]), related).canImport
    ).toBe(false);
  });

  it('recognizes a previously filled kit even after its owner renamed it', () => {
    const second = { ...kit, itemId: 'another-source' };
    const saved = {
      ...target,
      title: 'Different name',
      gemsFlowItemIds: [kit.itemId, second.itemId],
    };
    const matches = matchGemsFlowKits([kit, second], 'account', [saved]);
    expect(matches).toMatchObject([
      { kind: 'imported', libraryId: saved.id },
      { kind: 'imported', libraryId: saved.id },
    ]);
    expect(planGemsFlowImport(matches, [saved], undefined, related).canImport).toBe(false);
  });

  const many = <T extends object>(row: T, count: number) =>
    Array.from({ length: count }, (_, i) => ({ ...row, itemId: `row-${i}` }));
  it.each([
    ['colors', { kitColors: many(kitColors[0], 1001) }],
    ['sessions', { timeEntries: many(timeEntries[0], 1001) }],
    ['photos', { photos: many(photos[1], 101) }],
    ['tags', {}, { tags: many({}, 101).map(row => row.itemId) }],
  ])('leaves out a kit with too many %s and imports the rest', (_, records, fields = {}) => {
    const large = gemsflow(fields);
    const other = gemsflow({ itemId: 'other' });
    const matches = [large, other].map(kit => ({ kit, kind: 'new' as const }));
    const plan = planGemsFlowImport(matches, [], undefined, { ...related, ...records });
    expect(plan).toMatchObject({ create: [other], tooLarge: [large], canImport: true });
    expect(plan.related.size).toBe(0);
  });

  it('ignores a large chart the matched kit would not receive', () => {
    const populated = { ...target, hasKitColors: true };
    const matches = matchGemsFlowKits([kit], 'account', [populated]);
    const plan = planGemsFlowImport(matches, [populated], undefined, {
      ...related,
      kitColors: many(kitColors[0], 1001),
    });
    expect(plan.fill).toHaveLength(1);
    expect(plan.tooLarge).toBeUndefined();
  });

  it('never turns a disappeared fill target into a new kit', () => {
    const matches = matchGemsFlowKits([kit], 'account', [target]);
    expect(planGemsFlowImport(matches, [], undefined, related).canImport).toBe(false);
  });
});
