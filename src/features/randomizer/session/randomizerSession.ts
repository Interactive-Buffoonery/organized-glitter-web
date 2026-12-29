import {
  DEFAULT_RANDOMIZER_ELIGIBILITY,
  type RandomizerEligibility,
  type WheelMode,
  type RandomizerMode,
  type RandomizerSpinMetadata,
  type RandomizerTarget,
} from '@/types/randomizer';

function libraryCraft(value: string | null): RandomizerMode {
  return value === 'coloring-book' || value === 'coloring-page' ? value : 'diamond';
}

const EMPTY_SELECTION_PARAM = 'none';

function readListParam(params: URLSearchParams, key: string, fallback: string[]): string[] {
  const value = params.get(key);
  if (value === null) return fallback;
  return value.split(',').flatMap(item => {
    const trimmed = item.trim();
    return trimmed ? [trimmed] : [];
  });
}

export function parseRandomizerSearch(search: string): {
  mode: WheelMode;
  libraryMode: RandomizerMode;
  eligibility: RandomizerEligibility;
  collectionIds: string[] | null;
} {
  const params = new URLSearchParams(search);
  const modeParam = params.get('mode');
  return {
    collectionIds: params.has('collection')
      ? normalizeCollectionIds(params.getAll('collection'))
      : null,
    libraryMode: libraryCraft(params.has('collection') ? params.get('libraryMode') : modeParam),
    mode:
      params.has('collection') &&
      (modeParam === 'all' || (!modeParam && !params.has('projects') && !params.has('items')))
        ? 'all'
        : libraryCraft(modeParam),
    eligibility: {
      diamondStatuses: readListParam(
        params,
        'diamondStatus',
        DEFAULT_RANDOMIZER_ELIGIBILITY.diamondStatuses
      ),
      bookStatuses: readListParam(
        params,
        'bookStatus',
        DEFAULT_RANDOMIZER_ELIGIBILITY.bookStatuses
      ),
      pageStatuses: readListParam(
        params,
        'pageStatus',
        DEFAULT_RANDOMIZER_ELIGIBILITY.pageStatuses
      ),
      ownership: DEFAULT_RANDOMIZER_ELIGIBILITY.ownership,
    },
  };
}

export function normalizeCollectionIds(ids: readonly string[]): string[] {
  return [...new Set(ids.filter(Boolean))].sort();
}

export function normalizeRandomizerMode(
  mode: WheelMode,
  collectionIds: string[] | null,
  canUseDiamond: boolean,
  canUseColoring: boolean
): WheelMode {
  if (mode === 'all' && collectionIds === null) return canUseDiamond ? 'diamond' : 'coloring-book';
  if (!canUseColoring) return 'diamond';
  if (collectionIds !== null && (mode === 'coloring-book' || !canUseDiamond))
    return 'coloring-page';
  if (!canUseDiamond && mode === 'diamond') return 'coloring-book';
  return mode;
}

export function targetKey(target: RandomizerTarget, mixed = true) {
  return mixed ? `${target.mode}:${target.id}` : target.id;
}

export function mergeCraftTargets(kits: RandomizerTarget[], pages: RandomizerTarget[]) {
  return [...new Map([...kits, ...pages].map(target => [targetKey(target), target])).values()];
}

export function resolveTargetSelection(
  search: string,
  mode: WheelMode,
  targets: RandomizerTarget[]
): { ids: Set<string>; omitSelection: boolean } {
  const params = new URLSearchParams(search);
  const itemParam = params.get('items');
  const selectedParam = itemParam ?? (mode === 'diamond' ? params.get('projects') : null);
  const selectionParamKey = itemParam !== null ? 'items' : mode === 'diamond' ? 'projects' : null;
  if (params.has('collection') && !params.getAll('collection').some(Boolean)) {
    return { ids: new Set(), omitSelection: selectedParam === null };
  }
  if (selectedParam === EMPTY_SELECTION_PARAM) {
    return { ids: new Set(), omitSelection: false };
  }

  const requestedIds =
    selectedParam && selectionParamKey ? readListParam(params, selectionParamKey, []) : [];
  const availableIds = new Set(targets.map(target => targetKey(target, mode === 'all')));
  const validIds = requestedIds.filter(id => availableIds.has(id));
  if (validIds.length > 0 || (params.has('collection') && selectedParam !== null)) {
    return { ids: new Set(validIds), omitSelection: false };
  }
  return { ids: availableIds, omitSelection: true };
}

export function buildRandomizerUrl(
  currentHref: string,
  input: {
    mode: WheelMode;
    eligibility: RandomizerEligibility;
    collectionIds?: string[] | null;
    selectedTargetIds: ReadonlySet<string>;
    selection: 'default' | 'explicit' | 'preserve';
  }
): string {
  const url = new URL(currentHref);
  if (input.collectionIds == null) url.searchParams.delete('libraryMode');
  else if (!url.searchParams.has('collection')) {
    url.searchParams.set('libraryMode', libraryCraft(url.searchParams.get('mode')));
  }
  if (
    (input.mode === 'diamond' && input.collectionIds == null) ||
    (input.mode === 'all' && input.selection === 'default')
  )
    url.searchParams.delete('mode');
  else url.searchParams.set('mode', input.mode);

  if (input.selection !== 'preserve') {
    url.searchParams.delete('projects');
    if (input.selection === 'default') url.searchParams.delete('items');
    else
      url.searchParams.set(
        'items',
        [...input.selectedTargetIds].join(',') || EMPTY_SELECTION_PARAM
      );
  }

  url.searchParams.set('diamondStatus', input.eligibility.diamondStatuses.join(','));
  url.searchParams.set('bookStatus', input.eligibility.bookStatuses.join(','));
  url.searchParams.set('pageStatus', input.eligibility.pageStatuses.join(','));
  url.searchParams.delete('ownership');
  url.searchParams.delete('collection');
  if (input.collectionIds != null) {
    const ids = normalizeCollectionIds(input.collectionIds);
    for (const id of ids.length > 0 ? ids : ['']) url.searchParams.append('collection', id);
  }
  return url.toString();
}

function isSameTargetPool(current: RandomizerTarget[], next: RandomizerTarget[]): boolean {
  if (current.length !== next.length) return false;
  const nextTargetsById = new Map(next.map(target => [targetKey(target), target]));
  return current.every(target => {
    const nextTarget = nextTargetsById.get(targetKey(target));
    return (
      nextTarget != null &&
      target.mode === nextTarget.mode &&
      target.targetType === nextTarget.targetType &&
      target.title === nextTarget.title &&
      target.subtitle === nextTarget.subtitle &&
      target.statusLabel === nextTarget.statusLabel &&
      target.imageUrl === nextTarget.imageUrl &&
      target.href === nextTarget.href &&
      target.drillShape === nextTarget.drillShape &&
      target.completionPercentage === nextTarget.completionPercentage &&
      target.width === nextTarget.width &&
      target.height === nextTarget.height &&
      target.totalDiamonds === nextTarget.totalDiamonds &&
      JSON.stringify(target.selectedMetadata) === JSON.stringify(nextTarget.selectedMetadata)
    );
  });
}

export function reconcileTargetPool(
  current: RandomizerTarget[],
  next: RandomizerTarget[]
): RandomizerTarget[] {
  if (isSameTargetPool(current, next)) return current;
  const nextById = new Map(next.map(target => [targetKey(target), target]));
  const sameIds =
    current.length === next.length && current.every(target => nextById.has(targetKey(target)));
  return sameIds ? current.map(target => nextById.get(targetKey(target))!) : next;
}

export function buildSpinMetadata({
  target,
  collectionNames,
  eligibility,
  selectedTargetIds,
  selectedTargets,
}: {
  target: RandomizerTarget;
  mode: WheelMode;
  collectionNames?: string[];
  eligibility: RandomizerEligibility;
  selectedTargetIds: readonly string[];
  selectedTargets: readonly RandomizerTarget[];
}): RandomizerSpinMetadata {
  return {
    version: 1,
    mode: target.mode,
    ...(collectionNames?.length ? { collectionNames: [...collectionNames] } : {}),
    target: {
      ...(target.imageUrl ? { imageUrl: target.imageUrl } : {}),
      id: target.id,
      targetType: target.targetType,
      title: target.title,
      subtitle: target.subtitle,
      href: target.href,
    },
    eligibility: {
      ...eligibility,
      diamondStatuses: [...eligibility.diamondStatuses],
      bookStatuses: [...eligibility.bookStatuses],
      pageStatuses: [...eligibility.pageStatuses],
    },
    selectedTargetIds: [...selectedTargetIds],
    selectedTargets: selectedTargets.map(selectedTarget => ({
      id: selectedTarget.id,
      targetType: selectedTarget.targetType,
      title: selectedTarget.title,
      subtitle: selectedTarget.subtitle,
    })),
    section: undefined,
  };
}
