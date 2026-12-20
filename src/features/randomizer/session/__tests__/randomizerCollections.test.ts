import { describe, expect, it } from 'vitest';
import { DEFAULT_RANDOMIZER_ELIGIBILITY, type RandomizerTarget } from '@/types/randomizer';
import {
  buildRandomizerUrl,
  normalizeRandomizerMode,
  parseRandomizerSearch,
  resolveTargetSelection,
} from '../randomizerSession';

const kit: RandomizerTarget = {
  id: 'kit-a',
  mode: 'diamond',
  targetType: 'diamond_project',
  title: 'Aurora Wolves',
  subtitle: '',
  href: '/projects/kit-a',
  statusLabel: 'In progress',
  selectedMetadata: {},
};

describe('Randomizer collection bookmarks', () => {
  it.each([
    ['?collection=shire&collection=drill&collection=shire', ['drill', 'shire'], ['drill', 'shire']],
    ['?collection=', [], ['']],
    ['', null, []],
  ])('round-trips collection scope from %j', (search, scope, encoded) => {
    const { collectionIds } = parseRandomizerSearch(search);
    const url = new URL(
      buildRandomizerUrl('https://example.test/randomizer?collection=old&projects=old', {
        mode: 'diamond',
        eligibility: DEFAULT_RANDOMIZER_ELIGIBILITY,
        collectionIds,
        selectedTargetIds: new Set(),
        selection: 'default',
      })
    );

    expect(collectionIds).toStrictEqual(scope);
    expect(url.searchParams.getAll('collection')).toStrictEqual(encoded);
    expect(url.searchParams.has('projects')).toBe(false);
  });

  it.each([
    ['?collection=', [], true],
    ['?collection=shire&items=kit-a,removed-kit', ['kit-a'], false],
    ['?collection=shire&projects=removed-kit', [], false],
    ['?collection=shire&items=', [], false],
    ['?projects=removed-kit', ['kit-a', 'kit-b'], true],
  ])('restores only eligible explicit items from %j', (search, ids, omitSelection) => {
    const pool = [kit, { ...kit, id: 'kit-b', title: 'Quiet Forest' }];
    const selection = resolveTargetSelection(search, 'diamond', pool);
    expect([...selection.ids]).toStrictEqual(ids);
    expect(selection.omitSelection).toBe(omitSelection);
  });

  it.each([
    ['?mode=coloring-book&collection=shire', true, true, 'coloring-page'],
    ['?collection=shire', false, true, 'coloring-page'],
    ['?mode=coloring-book&collection=', true, false, 'diamond'],
    ['?mode=coloring-book', false, true, 'coloring-book'],
  ])('normalizes %j before a target request', (search, canUseDiamond, canUseColoring, mode) => {
    const parsed = parseRandomizerSearch(search);
    expect(
      normalizeRandomizerMode(parsed.mode, parsed.collectionIds, canUseDiamond, canUseColoring)
    ).toBe(mode);
  });
});
