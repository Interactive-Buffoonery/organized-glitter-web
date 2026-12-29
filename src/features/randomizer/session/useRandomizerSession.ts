import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import {
  useRandomizerHasTargets,
  useRandomizerTargets,
} from '@/hooks/queries/useRandomizerTargets';
import { useCollectionScope } from '@/hooks/queries/useCollectionScope';
import { collectionsEnabled, collectionSpinsEnabled } from '@/features/collections/flags';
import { createLogger } from '@/utils/logger';
import { getStructuredErrorReason } from '@/utils/error/structuredErrorReason';
import type {
  RandomizerEligibility,
  WheelMode,
  RandomizerSection,
  RandomizerSpinMetadata,
  RandomizerTarget,
} from '@/types/randomizer';
import { DEFAULT_RANDOMIZER_ELIGIBILITY } from '@/types/randomizer';
import {
  buildRandomizerUrl,
  buildSpinMetadata,
  normalizeCollectionIds,
  normalizeRandomizerMode,
  parseRandomizerSearch,
  reconcileTargetPool,
  resolveTargetSelection,
  targetKey,
} from './randomizerSession';

import { DIAMOND_STATUS_OPTIONS, PAGE_STATUS_OPTIONS } from '../statusOptions';

const logger = createLogger('useRandomizerSession');
const EMPTY_TARGETS: RandomizerTarget[] = [];
const UNFINISHED_COLORING_PAGE_STATUSES = PAGE_STATUS_OPTIONS.map(option => option.value);
const KIT_STATUSES = DIAMOND_STATUS_OPTIONS.map(option => option.value);

type CreateSpin = (params: {
  user: string;
  project?: string;
  project_title: string;
  project_company?: string;
  project_artist?: string;
  selected_projects: string[];
  metadata?: RandomizerSpinMetadata;
}) => Promise<{ id: string; metadata?: RandomizerSpinMetadata | null }>;

type UpdateSpinMetadata = (params: {
  userId: string;
  spinId: string;
  metadata: RandomizerSpinMetadata;
}) => Promise<unknown>;

type ListColoringPageTargets = (
  userId: string,
  eligibility: RandomizerEligibility,
  options: { bookId: string }
) => Promise<RandomizerTarget[]>;

interface UseRandomizerSessionParams {
  userId: string | undefined;
  canUseDiamond: boolean;
  canUseColoring: boolean;
  isLoadingVerticals: boolean;
  createSpin: CreateSpin;
  updateSpinMetadata: UpdateSpinMetadata;
  listColoringPageTargets: ListColoringPageTargets;
}

type RandomizerResultState = {
  lastSpinResult: RandomizerTarget | null;
  activeResultGeneration: number | null;
  sectionDraft: RandomizerSection | null;
  lastSpinRecordId: string | null;
  lastSpinMetadata: RandomizerSpinMetadata | null;
  isPickingPageFromBook: boolean;
  pagePickError: string | null;
  pagePickErrorReason: string | null;
};

const EMPTY_RESULT: RandomizerResultState = {
  lastSpinResult: null,
  activeResultGeneration: null,
  sectionDraft: null,
  lastSpinRecordId: null,
  lastSpinMetadata: null,
  isPickingPageFromBook: false,
  pagePickError: null,
  pagePickErrorReason: null,
};

const updateResultState = (
  state: RandomizerResultState,
  update: Partial<RandomizerResultState>
) => ({
  ...state,
  ...update,
});

export const useRandomizerSession = ({
  userId,
  canUseDiamond,
  canUseColoring,
  isLoadingVerticals,
  createSpin,
  updateSpinMetadata,
  listColoringPageTargets,
}: UseRandomizerSessionParams) => {
  const [search, setSearch] = useState(() =>
    typeof window === 'undefined' ? '' : window.location.search
  );
  const { mode, libraryMode, eligibility, collectionIds } = useMemo(
    () => parseRandomizerSearch(search),
    [search]
  );
  const canUseCollectionSpins = collectionsEnabled() && collectionSpinsEnabled();
  const isScoped = collectionIds !== null;
  const hasCollectionSelection = isScoped && collectionIds.length > 0;
  const {
    collections,
    isPending: isScopePending,
    isFetching: isScopeFetching,
    isError: isScopeError,
    refetch: refetchCollectionScope,
  } = useCollectionScope(canUseCollectionSpins ? collectionIds : null);
  const isScopeUnavailable =
    isScoped &&
    (!canUseCollectionSpins ||
      (hasCollectionSelection &&
        (isScopeError || (!isScopePending && collections.length !== collectionIds.length))));
  const isScopeLoading = hasCollectionSelection && isScopePending && !isScopeUnavailable;
  const canLoadTargets =
    !isLoadingVerticals &&
    Boolean(userId) &&
    !isScopeUnavailable &&
    !isScopeLoading &&
    (!isScoped || hasCollectionSelection);
  const [resultState, updateResult] = useReducer(updateResultState, EMPTY_RESULT);
  const {
    lastSpinResult: storedSpinResult,
    activeResultGeneration,
    sectionDraft,
    lastSpinRecordId,
    lastSpinMetadata,
    isPickingPageFromBook,
    pagePickError,
    pagePickErrorReason,
  } = resultState;
  const [settledPool, setSettledPool] = useState<{ key: string; targets: RandomizerTarget[] }>({
    key: '',
    targets: [],
  });
  const [spinRevision, setSpinRevision] = useState(0);
  const resultOperationGeneration = useRef(0);
  const sectionDraftRef = useRef<RandomizerSection | null>(null);
  const [sectionPersistenceQueues] = useState(() => new Map<string, Promise<void>>());

  const normalizedMode = isLoadingVerticals
    ? mode
    : normalizeRandomizerMode(mode, collectionIds, canUseDiamond, canUseColoring);
  const mixed = normalizedMode === 'all';
  const targetsQuery = useRandomizerTargets({
    userId,
    mode: mixed ? 'diamond' : normalizedMode,
    mixed,
    eligibility,
    collectionIds,
    enabled: canLoadTargets,
  });
  const { refetch: refetchTargets } = targetsQuery;

  const poolKey = JSON.stringify([userId, normalizedMode, eligibility, collectionIds]);
  const settledTargets = settledPool.key === poolKey ? settledPool.targets : EMPTY_TARGETS;
  const availableTargets = useMemo(() => {
    if (!canLoadTargets) return EMPTY_TARGETS;
    return targetsQuery.data
      ? reconcileTargetPool(settledTargets, targetsQuery.data)
      : settledTargets;
  }, [canLoadTargets, settledTargets, targetsQuery.data]);

  useEffect(() => {
    if (!canLoadTargets || !targetsQuery.data) return;
    setSettledPool(current =>
      current.key === poolKey && current.targets === availableTargets
        ? current
        : { key: poolKey, targets: availableTargets }
    );
  }, [availableTargets, canLoadTargets, poolKey, targetsQuery.data]);

  const isLoadingTargets =
    isScopeLoading || isLoadingVerticals || (canLoadTargets && targetsQuery.isLoading);
  const isCheckingScope =
    hasCollectionSelection && (isScopeFetching || targetsQuery.isFetching || targetsQuery.isPaused);
  const error = canLoadTargets ? targetsQuery.error : null;
  const selection = useMemo(
    () => resolveTargetSelection(search, normalizedMode, availableTargets),
    [search, normalizedMode, availableTargets]
  );
  const selectedTargets = useMemo(
    () => availableTargets.filter(target => selection.ids.has(targetKey(target, mixed))),
    [availableTargets, mixed, selection]
  );
  const selectedTargetIds = selection.ids;
  const hasExplicitEmptySelection = new URLSearchParams(search).get('items') === 'none';
  const canCheckPresence =
    canLoadTargets && !isLoadingTargets && !error && availableTargets.length === 0;
  const scopedPresence = useRandomizerHasTargets({
    userId,
    mode: isScoped ? 'diamond' : normalizedMode === 'all' ? 'diamond' : normalizedMode,
    collectionIds,
    enabled: isScoped
      ? canLoadTargets && (canUseDiamond || canCheckPresence)
      : canCheckPresence && hasExplicitEmptySelection,
  });
  const pagePresence = useRandomizerHasTargets({
    userId,
    mode: 'coloring-page',
    collectionIds,
    enabled: isScoped && canLoadTargets && (canUseColoring || canCheckPresence),
  });
  const hasKits = canUseDiamond && scopedPresence.data;
  const hasPages = canUseColoring && pagePresence.data;
  const singleCraft =
    hasKits && hasPages === false
      ? 'diamond'
      : hasPages && hasKits === false
        ? 'coloring-page'
        : null;
  const displayMode = mixed && singleCraft ? singleCraft : normalizedMode;
  const checkKits =
    isScoped && canCheckPresence && !!hasKits && (mixed || displayMode === 'diamond');
  const checkPages =
    isScoped && canCheckPresence && !!hasPages && (mixed || displayMode === 'coloring-page');
  const eligibleKits = useRandomizerHasTargets({
    userId,
    collectionIds,
    mode: 'diamond',
    enabled: checkKits,
    statuses: KIT_STATUSES,
  });
  const eligiblePages = useRandomizerHasTargets({
    userId,
    collectionIds,
    mode: 'coloring-page',
    enabled: checkPages,
    statuses: UNFINISHED_COLORING_PAGE_STATUSES,
  });
  const canExpandFilters =
    (checkKits && eligibleKits.data === true) || (checkPages && eligiblePages.data === true);
  const checkingRecovery =
    isScoped &&
    canCheckPresence &&
    (scopedPresence.isLoading ||
      pagePresence.isLoading ||
      (checkKits && eligibleKits.isLoading) ||
      (checkPages && eligiblePages.isLoading));
  const directResult = !error && selectedTargets.length === 1 ? selectedTargets[0] : null;
  const pickedPageFromBook =
    normalizedMode === 'coloring-book' && storedSpinResult?.targetType === 'coloring_page';
  const currentWinner = storedSpinResult
    ? (selectedTargets.find(
        target =>
          target.id === storedSpinResult.id && target.targetType === storedSpinResult.targetType
      ) ?? (!isScoped && (pickedPageFromBook || !directResult) ? storedSpinResult : null))
    : null;
  const lastSpinResult = currentWinner ?? directResult;

  const resultSessionKey = JSON.stringify([poolKey, spinRevision]);
  const spinSessionKey = JSON.stringify([
    resultSessionKey,
    [...selectedTargetIds].sort(),
    Boolean(error),
    isLoadingTargets,
    isScopeUnavailable,
  ]);
  const spinSession = useMemo(() => ({ key: spinSessionKey }), [spinSessionKey]);
  const activeSpinSession = useRef<{
    session: typeof spinSession;
    poolKey: string;
    targets: RandomizerTarget[];
    isCheckingScope: boolean;
  } | null>(null);

  useLayoutEffect(() => {
    activeSpinSession.current = {
      session: spinSession,
      poolKey,
      targets: selectedTargets,
      isCheckingScope,
    };
    return () => {
      activeSpinSession.current = null;
    };
  }, [isCheckingScope, poolKey, selectedTargets, spinSession]);

  useLayoutEffect(() => {
    return () => {
      resultOperationGeneration.current += 1;
    };
  }, []);

  const updateUrlParams = useCallback(
    (
      nextMode: WheelMode,
      nextEligibility: RandomizerEligibility,
      ids: ReadonlySet<string>,
      options: {
        collectionIds?: string[] | null;
        omitSelection?: boolean;
        preserveSelection?: boolean;
      } = {}
    ) => {
      if (typeof window === 'undefined') return;
      const nextUrl = buildRandomizerUrl(window.location.href, {
        mode: nextMode,
        eligibility: nextEligibility,
        collectionIds: options.collectionIds === undefined ? collectionIds : options.collectionIds,
        selectedTargetIds: ids,
        selection: options.preserveSelection
          ? 'preserve'
          : options.omitSelection
            ? 'default'
            : 'explicit',
      });
      if (nextUrl !== window.location.href) {
        window.history.replaceState(window.history.state, '', nextUrl);
        setSearch(new URL(nextUrl).search);
      }
    },
    [collectionIds]
  );

  useEffect(() => {
    if (isLoadingVerticals) return;
    if (!canLoadTargets || !targetsQuery.data || isCheckingScope || error) {
      if (isScoped) {
        updateUrlParams(normalizedMode, eligibility, selection.ids, { preserveSelection: true });
      }
      return;
    }
    const clearLegacyEmptySelection =
      !isScoped &&
      hasExplicitEmptySelection &&
      availableTargets.length === 0 &&
      scopedPresence.data === false &&
      !scopedPresence.isFetching &&
      !scopedPresence.error;
    const params = new URLSearchParams(search);
    if (
      !isScoped &&
      mode === normalizedMode &&
      availableTargets.length === 0 &&
      !params.has('items') &&
      !params.has('projects')
    )
      return;

    updateUrlParams(normalizedMode, eligibility, selection.ids, {
      omitSelection: selection.omitSelection || clearLegacyEmptySelection,
    });
  }, [
    availableTargets.length,
    canLoadTargets,
    eligibility,
    error,
    hasExplicitEmptySelection,
    isCheckingScope,
    isLoadingVerticals,
    isScoped,
    mode,
    normalizedMode,
    scopedPresence.data,
    scopedPresence.error,
    scopedPresence.isFetching,
    search,
    selection,
    targetsQuery.data,
    updateUrlParams,
  ]);

  const resetResult = useCallback(() => {
    resultOperationGeneration.current += 1;
    sectionDraftRef.current = null;
    updateResult(EMPTY_RESULT);
  }, []);

  useEffect(resetResult, [resetResult, resultSessionKey]);

  useEffect(() => {
    if (storedSpinResult && !currentWinner && canLoadTargets && targetsQuery.data && !error) {
      resetResult();
    }
  }, [storedSpinResult, currentWinner, canLoadTargets, targetsQuery.data, error, resetResult]);

  const setMode = useCallback(
    (nextMode: WheelMode) => {
      const safeMode = normalizeRandomizerMode(
        nextMode,
        collectionIds,
        canUseDiamond,
        canUseColoring
      );
      resetResult();
      updateUrlParams(safeMode, eligibility, new Set(), { omitSelection: true });
    },
    [canUseColoring, canUseDiamond, collectionIds, eligibility, resetResult, updateUrlParams]
  );

  const setCollectionIds = useCallback(
    (ids: string[] | null) => {
      const nextIds = ids === null ? null : normalizeCollectionIds(ids);
      if (JSON.stringify(nextIds) === JSON.stringify(collectionIds)) return;
      const safeMode = normalizeRandomizerMode(
        nextIds === null ? libraryMode : 'all',
        nextIds,
        canUseDiamond,
        canUseColoring
      );
      resetResult();
      updateUrlParams(safeMode, eligibility, new Set(), {
        collectionIds: nextIds,
        omitSelection: true,
      });
    },
    [
      canUseColoring,
      canUseDiamond,
      collectionIds,
      eligibility,
      libraryMode,
      resetResult,
      updateUrlParams,
    ]
  );

  const updateEligibility = useCallback(
    (patch: Partial<RandomizerEligibility>) => {
      const nextEligibility = { ...eligibility, ...patch };
      resetResult();
      updateUrlParams(normalizedMode, nextEligibility, new Set(), {
        preserveSelection: isScoped,
        omitSelection: !hasExplicitEmptySelection,
      });
    },
    [eligibility, hasExplicitEmptySelection, isScoped, normalizedMode, resetResult, updateUrlParams]
  );

  const resetEligibility = useCallback(() => {
    updateEligibility(DEFAULT_RANDOMIZER_ELIGIBILITY);
  }, [updateEligibility]);

  const toggleTarget = useCallback(
    (targetId: string) => {
      setSpinRevision(value => value + 1);
      const next = new Set(selectedTargetIds);
      if (next.has(targetId)) next.delete(targetId);
      else next.add(targetId);
      updateUrlParams(normalizedMode, eligibility, next);
    },
    [eligibility, normalizedMode, selectedTargetIds, updateUrlParams]
  );

  const selectAllTargets = useCallback(() => {
    setSpinRevision(value => value + 1);
    updateUrlParams(normalizedMode, eligibility, new Set(), { omitSelection: true });
  }, [eligibility, normalizedMode, updateUrlParams]);

  const selectNoTargets = useCallback(() => {
    setSpinRevision(value => value + 1);
    updateUrlParams(normalizedMode, eligibility, new Set());
  }, [eligibility, normalizedMode, updateUrlParams]);

  const revalidateSpin = useCallback(async () => {
    if (isScopeUnavailable || !hasCollectionSelection) return false;
    const refreshed = await refetchTargets();
    if (activeSpinSession.current?.poolKey !== poolKey) return false;
    const isOwnedScope = await refetchCollectionScope();
    if (
      !isOwnedScope ||
      refreshed.error ||
      !refreshed.data ||
      activeSpinSession.current?.session !== spinSession
    )
      return false;
    const ids = resolveTargetSelection(window.location.search, normalizedMode, refreshed.data).ids;
    return ids.size === selectedTargetIds.size && [...ids].every(id => selectedTargetIds.has(id));
  }, [
    hasCollectionSelection,
    isScopeUnavailable,
    normalizedMode,
    poolKey,
    refetchCollectionScope,
    refetchTargets,
    selectedTargetIds,
    spinSession,
  ]);

  const buildMetadata = useCallback(
    (
      target: RandomizerTarget,
      options: {
        mode?: WheelMode;
        eligibility?: RandomizerEligibility;
        selectedTargetIds?: string[];
        selectedTargets?: RandomizerTarget[];
      } = {}
    ) =>
      buildSpinMetadata({
        target,
        mode: options.mode ?? normalizedMode,
        collectionNames: collections.map(collection => collection.name),
        eligibility: options.eligibility ?? eligibility,
        selectedTargetIds: options.selectedTargetIds ?? selectedTargets.map(item => item.id),
        selectedTargets: options.selectedTargets ?? selectedTargets,
      }),
    [collections, eligibility, normalizedMode, selectedTargets]
  );

  const persistSectionMetadata = useCallback(
    ({
      userId,
      spinId,
      metadata,
    }: {
      userId: string;
      spinId: string;
      metadata: RandomizerSpinMetadata;
    }) => {
      const previousUpdate = sectionPersistenceQueues.get(spinId) ?? Promise.resolve();
      const currentUpdate = previousUpdate.then(async () => {
        await updateSpinMetadata({ userId, spinId, metadata });
      });
      const settledUpdate = currentUpdate.then(
        () => undefined,
        () => undefined
      );

      sectionPersistenceQueues.set(spinId, settledUpdate);
      void settledUpdate.then(() => {
        if (sectionPersistenceQueues.get(spinId) === settledUpdate) {
          sectionPersistenceQueues.delete(spinId);
        }
      });

      return currentUpdate;
    },
    [sectionPersistenceQueues, updateSpinMetadata]
  );

  const handleSpinComplete = useCallback(
    async (completedTarget: RandomizerTarget) => {
      const active = activeSpinSession.current;
      if (
        active?.session !== spinSession ||
        active.isCheckingScope ||
        error ||
        isLoadingTargets ||
        isScopeUnavailable ||
        selectedTargetIds.size < 2
      )
        return;
      const matchingTarget = active.targets.find(
        target =>
          target.id === completedTarget.id && target.targetType === completedTarget.targetType
      );
      if (isScoped && !matchingTarget) return;
      const selectedTarget = matchingTarget ?? completedTarget;
      if (!userId) {
        logger.error('No user ID available for spin recording');
        return;
      }

      const operationGeneration = ++resultOperationGeneration.current;
      sectionDraftRef.current = null;
      updateResult({
        ...EMPTY_RESULT,
        activeResultGeneration: operationGeneration,
        lastSpinResult: selectedTarget,
      });

      try {
        const metadata = buildMetadata(selectedTarget);
        const createdSpin = await createSpin({
          user: userId,
          project: selectedTarget.targetType === 'diamond_project' ? selectedTarget.id : undefined,
          project_title: selectedTarget.title,
          project_company:
            typeof selectedTarget.selectedMetadata.company === 'string'
              ? selectedTarget.selectedMetadata.company
              : undefined,
          project_artist:
            typeof selectedTarget.selectedMetadata.artist === 'string'
              ? selectedTarget.selectedMetadata.artist
              : undefined,
          selected_projects: metadata.selectedTargetIds,
          metadata,
        });

        if (operationGeneration !== resultOperationGeneration.current) return;

        const latestSection = sectionDraftRef.current;
        const persistedMetadata = createdSpin.metadata ?? metadata;
        const latestMetadata = latestSection
          ? { ...persistedMetadata, section: latestSection }
          : persistedMetadata;
        updateResult({ lastSpinRecordId: createdSpin.id, lastSpinMetadata: latestMetadata });

        if (latestSection) {
          try {
            await persistSectionMetadata({
              userId: userId,
              spinId: createdSpin.id,
              metadata: latestMetadata,
            });
          } catch (error) {
            logger.error('Failed to persist section selected while recording randomizer spin', {
              error,
              spinId: createdSpin.id,
              selectedTargetId: selectedTarget.id,
            });
          }
        }
      } catch (error) {
        if (operationGeneration === resultOperationGeneration.current) {
          updateResult({ lastSpinRecordId: null, lastSpinMetadata: null });
        }
        logger.error('Failed to record randomizer spin', {
          error,
          selectedTargetId: selectedTarget.id,
          selectedTargetTitle: selectedTarget.title,
        });
      }
    },
    [
      buildMetadata,
      createSpin,
      persistSectionMetadata,
      selectedTargetIds,
      userId,
      spinSession,
      error,
      isLoadingTargets,
      isScopeUnavailable,
      isScoped,
    ]
  );

  const pickRandomPageFromBook = useCallback(
    async (bookTarget: RandomizerTarget) => {
      if (
        !userId ||
        isScoped ||
        activeSpinSession.current?.session !== spinSession ||
        bookTarget.targetType !== 'coloring_book'
      )
        return;

      const bookId = bookTarget.selectedMetadata.coloringBook;
      if (typeof bookId !== 'string' || bookId.length === 0) return;

      const operationGeneration = ++resultOperationGeneration.current;
      sectionDraftRef.current = null;
      updateResult({
        isPickingPageFromBook: true,
        pagePickError: null,
        pagePickErrorReason: null,
      });

      try {
        const pageEligibility: RandomizerEligibility = {
          ...eligibility,
          pageStatuses: UNFINISHED_COLORING_PAGE_STATUSES,
        };
        const pageTargets = await listColoringPageTargets(userId, pageEligibility, { bookId });

        if (operationGeneration !== resultOperationGeneration.current) return;

        if (pageTargets.length === 0) {
          updateResult({
            pagePickError: 'No unfinished pages match this book yet.',
            pagePickErrorReason: 'no_matching_pages',
          });
          return;
        }

        const selectedPage = pageTargets[Math.floor(Math.random() * pageTargets.length)];
        const selectedPageIds = pageTargets.map(target => target.id);
        const metadata = buildMetadata(selectedPage, {
          mode: 'coloring-page',
          eligibility: pageEligibility,
          selectedTargetIds: selectedPageIds,
          selectedTargets: pageTargets,
        });

        updateResult({
          lastSpinResult: selectedPage,
          activeResultGeneration: operationGeneration,
          sectionDraft: null,
          lastSpinRecordId: null,
          lastSpinMetadata: null,
        });

        try {
          const createdSpin = await createSpin({
            user: userId,
            project_title: selectedPage.title,
            selected_projects: selectedPageIds,
            metadata,
          });

          if (operationGeneration !== resultOperationGeneration.current) return;

          updateResult({
            lastSpinRecordId: createdSpin.id,
            lastSpinMetadata: createdSpin.metadata ?? metadata,
          });
        } catch (error) {
          if (operationGeneration === resultOperationGeneration.current) {
            updateResult({ lastSpinRecordId: null, lastSpinMetadata: null });
          }
          logger.error('Failed to record scoped coloring page randomizer spin', {
            error,
            selectedTargetId: selectedPage.id,
            selectedTargetTitle: selectedPage.title,
            sourceBookId: bookId,
          });
        }
      } catch (error) {
        if (operationGeneration === resultOperationGeneration.current) {
          updateResult({
            pagePickError: 'Could not pick a page from this book. Please try again.',
            pagePickErrorReason: getStructuredErrorReason(error) ?? 'page_pick_failed',
          });
        }
        logger.error('Failed to pick random coloring page from book', {
          error,
          sourceBookId: bookId,
        });
      } finally {
        if (operationGeneration === resultOperationGeneration.current) {
          updateResult({ isPickingPageFromBook: false });
        }
      }
    },
    [buildMetadata, createSpin, eligibility, isScoped, listColoringPageTargets, spinSession, userId]
  );

  const handleSectionChange = useCallback(
    async (section: RandomizerSection) => {
      if (directResult && !currentWinner) {
        updateResult({ sectionDraft: section });
        return;
      }
      if (
        activeResultGeneration === null ||
        activeResultGeneration !== resultOperationGeneration.current
      ) {
        return;
      }

      sectionDraftRef.current = section;
      updateResult({ sectionDraft: section });

      if (!userId || !lastSpinRecordId || !lastSpinMetadata) return;

      const nextMetadata = {
        ...lastSpinMetadata,
        section,
      };

      updateResult({ lastSpinMetadata: nextMetadata });

      await persistSectionMetadata({
        userId: userId,
        spinId: lastSpinRecordId,
        metadata: nextMetadata,
      });
    },
    [
      directResult,
      currentWinner,
      activeResultGeneration,
      lastSpinMetadata,
      lastSpinRecordId,
      persistSectionMetadata,
      userId,
    ]
  );

  const clearLastResult = useCallback(() => {
    setSpinRevision(value => value + 1);
    resetResult();
  }, [resetResult]);

  const totalTargets = availableTargets.length;
  const selectedCount = selectedTargetIds.size;
  const stats = {
    totalTargets,
    selectedCount,
    canSpin: selectedCount > 1 && !isLoadingTargets && !isCheckingScope && !error,
    hasTargets: totalTargets > 0,
    hasSelection: selectedCount > 0,
  };
  const scopeState = !isScoped
    ? 'library'
    : isScopeUnavailable
      ? 'unavailable'
      : !hasCollectionSelection
        ? 'empty-selection'
        : isLoadingTargets
          ? 'loading'
          : totalTargets > 0
            ? 'ready'
            : 'no-matches';

  return {
    mode:
      normalizedMode === 'all'
        ? (lastSpinResult?.mode ?? singleCraft ?? 'diamond')
        : normalizedMode,
    wheelMode: displayMode,
    mixed,
    showCraftSelector:
      !isScoped || Boolean((hasPages && hasKits) || (singleCraft && displayMode !== singleCraft)),
    directResult: Boolean(directResult && !currentWinner),
    spinSessionKey,
    eligibility,
    collectionIds,
    selectedCollections: collections,
    canUseCollectionSpins,
    scopeState,
    isCheckingScope,
    canExpandFilters,
    checkingRecovery,
    emptyCollection: scopedPresence.data === false && pagePresence.data === false,
    canRetryScope: hasCollectionSelection && canUseCollectionSpins,
    refetchCollectionScope,
    refetchTargets,
    beforeSpin: isScoped ? revalidateSpin : undefined,
    availableTargets,
    selectedTargets,
    selectedTargetIds,
    activeResultGeneration,
    lastSpinResult,
    lastSpinMetadata: currentWinner ? lastSpinMetadata : null,
    sectionDraft: storedSpinResult && !currentWinner ? null : sectionDraft,
    stats,
    lastPoolWasEmpty: settledPool.key !== '' && settledPool.targets.length === 0,
    isLoadingTargets,
    isPickingPageFromBook,
    error,
    pagePickError,
    pagePickErrorReason,
    setMode,
    setCollectionIds,
    updateEligibility,
    resetEligibility,
    toggleTarget,
    selectAllTargets,
    selectNoTargets,
    handleSpinComplete,
    handleSectionChange,
    pickRandomPageFromBook,
    clearLastResult,
  };
};
