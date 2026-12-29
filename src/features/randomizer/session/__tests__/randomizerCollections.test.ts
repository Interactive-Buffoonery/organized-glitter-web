import { describe, expect, it } from 'vitest';
import { DEFAULT_RANDOMIZER_ELIGIBILITY, type RandomizerTarget } from '@/types/randomizer';
import {
  buildRandomizerUrl,
  buildSpinMetadata,
  mergeCraftTargets,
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

const page: RandomizerTarget = {
  ...kit,
  mode: 'coloring-page',
  targetType: 'coloring_page',
  title: 'Garden, page 4',
  href: '/coloring/garden/pages/kit-a',
};

it('gives overlapping members one slot each and keeps same-ID pages selectable apart from kits', () => {
  const targets = mergeCraftTargets([kit, kit], [page, page]);
  expect(targets).toStrictEqual([kit, page]);
  const selection = resolveTargetSelection(
    '?collection=shire&items=coloring-page:kit-a',
    'all',
    targets
  );
  expect([...selection.ids]).toStrictEqual(['coloring-page:kit-a']);
});

it('reopens a collection on all crafts unless a specific tab was bookmarked', () => {
  expect(parseRandomizerSearch('?collection=shire').mode).toBe('all');
  const url = buildRandomizerUrl('https://example.test/randomizer', {
    mode: 'diamond',
    collectionIds: ['shire'],
    eligibility: DEFAULT_RANDOMIZER_ELIGIBILITY,
    selectedTargetIds: new Set(),
    selection: 'default',
  });
  expect(new URL(url).searchParams.get('mode')).toBe('diamond');
});

it('records a mixed page win under Pages with its destination and collection snapshot', () => {
  const metadata = buildSpinMetadata({
    target: page,
    mode: 'all',
    collectionNames: ['Shire'],
    eligibility: DEFAULT_RANDOMIZER_ELIGIBILITY,
    selectedTargetIds: ['kit-a', 'kit-a'],
    selectedTargets: [kit, page],
  });
  expect(metadata.mode).toBe('coloring-page');
  expect(metadata.target.href).toBe('/coloring/garden/pages/kit-a');
  expect(metadata.collectionNames).toStrictEqual(['Shire']);
});

it('remembers Books while switching collection tabs so Entire Library can reopen it', () => {
  const input = {
    collectionIds: ['shire'],
    eligibility: DEFAULT_RANDOMIZER_ELIGIBILITY,
    selectedTargetIds: new Set<string>(),
    selection: 'default' as const,
  };
  const mixed = buildRandomizerUrl('https://example.test/randomizer?mode=coloring-book', {
    ...input,
    mode: 'all',
  });
  const kits = buildRandomizerUrl(mixed, { ...input, mode: 'diamond' });
  const { libraryMode } = parseRandomizerSearch(new URL(kits).search);
  expect(libraryMode).toBe('coloring-book');
  const library = buildRandomizerUrl(kits, { ...input, collectionIds: null, mode: libraryMode });
  expect(new URL(library).searchParams.has('libraryMode')).toBe(false);
});
