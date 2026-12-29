import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Lightbulb } from 'lucide-react';
import MainLayout from '@/components/layout/MainLayout';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  RandomizerCollectionControl,
  RandomizerControlsPanel,
  RandomizerCraftSelector,
} from '@/components/randomizer/RandomizerControlsPanel';
import { RandomizerNextUpPanel } from '@/components/randomizer/RandomizerNextUpPanel';
import { RandomizerPageHeader } from '@/components/randomizer/RandomizerPageHeader';
import { RandomizerResultPanel } from '@/components/randomizer/RandomizerResultPanel';
import { RandomizerTargetSelector } from '@/components/randomizer/RandomizerTargetSelector';
import { RandomizerWheel } from '@/components/randomizer/RandomizerWheel';
import { SpinHistory } from '@/components/randomizer/SpinHistory';
import { collectionsEnabled } from '@/features/collections/flags';
import { useAuth } from '@/hooks/useAuth';
import { useAppReady } from '@/hooks/useAppReady';
import { useRandomizer } from '@/hooks/useRandomizer';
import { cn } from '@/lib/utils';
import { useCollectionShelf } from '@/hooks/queries/useLibraryCollections';
import type { WheelMode } from '@/types/randomizer';
import { nextUpKey } from '@/features/randomizer/nextUp';

const getSpinLabel = (mode: WheelMode) => {
  if (mode === 'coloring-book') return 'Pick a book';
  if (mode === 'coloring-page') return 'Pick a page';
  return 'Spin';
};

const getSelectorTitle = (mode: WheelMode) => {
  if (mode === 'all') return 'Kits and pages';
  if (mode === 'coloring-book') return 'Books';
  if (mode === 'coloring-page') return 'Pages';
  return 'Projects';
};

const getEmptyCopy = (mode: WheelMode) => {
  if (mode === 'coloring-book') {
    return {
      ctaLabel: 'Add coloring book',
      ctaHref: '/projects/new?craft=coloring',
    };
  }

  if (mode === 'coloring-page') {
    return {
      ctaLabel: 'Open coloring library',
      ctaHref: '/coloring',
    };
  }

  return {
    ctaLabel: 'Add project',
    ctaHref: '/projects/new',
  };
};

const getNoSelectionCopy = (mode: WheelMode) => {
  if (mode === 'coloring-book') return 'No books are currently selected.';
  if (mode === 'coloring-page') return 'No pages are currently selected.';
  return 'No projects are currently selected.';
};

function RandomizerLoadingState() {
  return (
    <div
      className="flex w-full flex-col items-center gap-5"
      role="status"
      aria-label="Loading randomizer"
    >
      <div className="bg-muted/70 h-20 w-full max-w-lg animate-pulse rounded-lg" />
      <div className="bg-muted h-11 w-44 animate-pulse rounded-md" />
    </div>
  );
}

function ProjectRandomizerSession({
  userId,
  fromCollection,
  backToCollections,
}: {
  userId?: string;
  fromCollection?: string;
  backToCollections: boolean;
}) {
  useAppReady();
  const {
    wheelMode: mode,
    directResult,
    showCraftSelector,
    mixed,
    canUseDiamond,
    canUseColoring,
    eligibility,
    collectionIds,
    selectedCollections,
    canUseCollectionSpins: collectionsAvailable,
    scopeState,
    emptyCollection,
    canExpandFilters,
    checkingRecovery,
    canRetryScope,
    beforeSpin,
    isCheckingScope,
    refetchCollectionScope,
    refetchTargets,
    availableTargets,
    selectedTargets,
    spinSessionKey,
    selectedTargetIds,
    randomizerNextUp,
    activeNextUpTarget,
    activeResultGeneration,
    lastSpinResult,
    lastSpinMetadata,
    sectionDraft,
    stats,
    isLoadingTargets,
    lastPoolWasEmpty,
    isCreatingSpin,
    isSavingNextUp,
    isSavingProgressNote,
    isSavingRandomizerNote,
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
    toggleNextUpTarget,
    reorderNextUp,
    replacesNextUp,
    nextUpFailed,
    retryNextUp,
    handleSpinComplete,
    handleSectionChange,
    pickRandomPageFromBook,
    clearLastResult,
    saveDiamondProgressNote,
    saveRandomizerNote,
    canSaveRandomizerNote,
    canSaveNextUp,
    canPickRandomPageFromBook,
    getDefaultRandomizerNote,
    getDefaultDiamondProgressNote,
  } = useRandomizer();

  const isScoped = collectionIds !== null;
  const shelf = useCollectionShelf(
    userId ?? '',
    1,
    '',
    { kits: false, pages: false, history: false },
    collectionsAvailable && !isScoped
  );
  const canUseCollectionSpins =
    collectionsAvailable && (isScoped || Boolean(shelf.data?.items.length));
  const selectorTitle = getSelectorTitle(mode);
  const spinLabel = lastSpinResult ? 'Spin again' : getSpinLabel(mode);
  const emptyCopy = getEmptyCopy(mode);
  const collectionControl = React.useRef<HTMLDivElement>(null);
  const openCollectionPicker = () => collectionControl.current?.querySelector('button')?.click();
  const noSelectionCopy = getNoSelectionCopy(mode);
  const scopeUnavailable = scopeState === 'unavailable';
  const hasLoadedTargetsSuccessfully = !isLoadingTargets && !error && !scopeUnavailable;
  const hasNoTargets = hasLoadedTargetsSuccessfully && !stats.hasTargets;
  const useEmptyLayout = hasNoTargets || (isLoadingTargets && lastPoolWasEmpty);
  const hasNoSelection = hasLoadedTargetsSuccessfully && stats.hasTargets && !stats.hasSelection;
  const showFilters = !scopeUnavailable && scopeState !== 'empty-selection';

  const singleMatch =
    hasLoadedTargetsSuccessfully && availableTargets.length === 1 && directResult != null;
  const showWheel = hasLoadedTargetsSuccessfully && stats.selectedCount > 1;
  const winnerRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (activeResultGeneration != null && window.matchMedia('(max-width: 1023px)').matches) {
      winnerRef.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [activeResultGeneration]);
  const renderResult = (actions?: React.ReactNode) => (
    <RandomizerResultPanel
      singleMatch={singleMatch}
      wheelActions={actions}
      winnerRef={winnerRef}
      target={lastSpinResult}
      section={sectionDraft}
      onSectionChange={handleSectionChange}
      progressNote={{
        onSave: saveDiamondProgressNote,
        getDefault: getDefaultDiamondProgressNote,
        disabled: isCheckingScope,
        isSaving: isSavingProgressNote,
      }}
      randomizerNote={
        canSaveRandomizerNote
          ? {
              onSave: saveRandomizerNote,
              getDefault: getDefaultRandomizerNote,
              disabled: isCheckingScope,
              isSaving: isSavingRandomizerNote,
            }
          : undefined
      }
      pagePicker={
        canPickRandomPageFromBook
          ? {
              onPick: pickRandomPageFromBook,
              isPicking: isPickingPageFromBook,
              error: pagePickError,
              errorReason: pagePickErrorReason,
            }
          : undefined
      }
      nextUp={
        canSaveNextUp
          ? {
              target: activeNextUpTarget,
              replaces: replacesNextUp,
              onToggle: toggleNextUpTarget,
              isSaving: isSavingNextUp || isCheckingScope,
            }
          : undefined
      }
      collectionNames={
        collectionIds?.length === 1
          ? undefined
          : (lastSpinMetadata?.collectionNames ?? selectedCollections.map(item => item.name))
      }
      onClear={directResult ? undefined : clearLastResult}
    />
  );
  const targetSelector = (
    <RandomizerTargetSelector
      key={JSON.stringify([mode, collectionIds])}
      mixed={mixed}
      targets={availableTargets}
      selectedTargetIds={selectedTargetIds}
      onTargetToggle={toggleTarget}
      onSelectAll={selectAllTargets}
      onSelectNone={selectNoTargets}
      isLoading={isLoadingTargets}
      compact={canUseCollectionSpins}
      title={selectorTitle}
    />
  );

  return (
    <MainLayout>
      <div className="container mx-auto px-3 py-4 sm:px-4 sm:py-6">
        <RandomizerPageHeader
          fromCollection={scopeUnavailable ? undefined : fromCollection}
          collectionName={
            selectedCollections.find(collection => collection.id === fromCollection)?.name
          }
          backToCollections={backToCollections}
        />

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertDescription>
              Failed to load randomizer data.
              <Button type="button" variant="link" onClick={() => void refetchTargets()}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {showCraftSelector && (
          <RandomizerCraftSelector
            mode={mode}
            canUseDiamond={canUseDiamond}
            canUseColoring={canUseColoring}
            canUseBooks={!isScoped}
            onModeChange={setMode}
          />
        )}

        <div
          className={cn(
            'grid min-w-0',
            canUseCollectionSpins
              ? 'gap-5 sm:grid-cols-2 sm:grid-rows-[auto_1fr] sm:gap-y-4 xl:gap-x-12'
              : 'gap-5 md:grid-cols-2 md:grid-rows-[auto_1fr] xl:gap-x-12'
          )}
        >
          <div className="min-w-0 space-y-3">
            {canUseCollectionSpins && (
              <RandomizerCollectionControl
                controlRef={collectionControl}
                value={collectionIds}
                onChange={setCollectionIds}
              />
            )}
            {showFilters && (
              <RandomizerControlsPanel
                highlightFilters={canExpandFilters}
                count={hasLoadedTargetsSuccessfully ? stats.totalTargets : null}
                mode={mode}
                eligibility={eligibility}
                onEligibilityChange={updateEligibility}
                onResetEligibility={resetEligibility}
              />
            )}
          </div>
          <section
            aria-label="Make a pick"
            className={cn(
              'min-w-0',
              useEmptyLayout
                ? 'col-start-1 row-start-2'
                : canUseCollectionSpins
                  ? 'sm:col-start-2 sm:row-span-2 sm:row-start-1'
                  : 'md:col-start-2 md:row-span-2 md:row-start-1'
            )}
          >
            <div className="flex min-w-0 flex-col items-center">
              {scopeUnavailable ? (
                <Alert variant="destructive" className="max-w-lg">
                  <AlertDescription>
                    {canRetryScope
                      ? 'One or more selected collections are unavailable.'
                      : 'Collection spins are unavailable.'}
                    <span className="mt-2 flex flex-wrap gap-2">
                      {canRetryScope ? (
                        <>
                          <Button
                            type="button"
                            variant="glass"
                            size="sm"
                            onClick={() => void refetchCollectionScope()}
                            disabled={isCheckingScope}
                          >
                            Retry
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setCollectionIds([])}
                          >
                            Clear collection selection
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          variant="glass"
                          size="sm"
                          onClick={() => setCollectionIds(null)}
                        >
                          Entire Library
                        </Button>
                      )}
                    </span>
                  </AlertDescription>
                </Alert>
              ) : isLoadingTargets ? (
                <RandomizerLoadingState />
              ) : (
                <>
                  {showWheel && (
                    <RandomizerWheel
                      sessionKey={spinSessionKey}
                      targets={selectedTargets}
                      onSpinComplete={handleSpinComplete}
                      beforeSpin={beforeSpin}
                      compact={canUseCollectionSpins}
                      disabled={!stats.canSpin || isCreatingSpin}
                      spinLabel={spinLabel}
                      renderResult={lastSpinResult ? renderResult : undefined}
                    />
                  )}

                  {hasNoTargets && isScoped && !checkingRecovery && !canExpandFilters && (
                    <Alert className="max-w-lg text-left">
                      <Lightbulb className="size-4" />
                      <AlertDescription>
                        <span className="block font-medium">
                          {scopeState === 'empty-selection'
                            ? 'Choose a collection or Entire Library.'
                            : emptyCollection
                              ? collectionIds.length === 1
                                ? 'This collection is empty.'
                                : 'These collections are empty.'
                              : null}
                        </span>
                        <span className="mt-3 flex flex-wrap gap-2">
                          {emptyCollection && collectionIds.length === 1 ? (
                            <Button variant="glass" size="sm" asChild>
                              <Link to={`/collections/${collectionIds[0]}`}>Add items</Link>
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            onClick={openCollectionPicker}
                          >
                            Choose collections
                          </Button>
                        </span>
                      </AlertDescription>
                    </Alert>
                  )}

                  {hasNoTargets && !isScoped && (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="glass" size="sm" asChild>
                        <Link to={emptyCopy.ctaHref}>{emptyCopy.ctaLabel}</Link>
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={resetEligibility}>
                        Loosen filters
                      </Button>
                    </div>
                  )}

                  {hasNoSelection && (
                    <Alert className="mt-6 max-w-lg text-left">
                      <Lightbulb className="size-4" />
                      <AlertDescription>
                        {noSelectionCopy} Select items from the list or loosen the filters.
                        <span className="mt-3 flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="glass"
                            size="sm"
                            onClick={selectAllTargets}
                          >
                            Select all
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={resetEligibility}
                          >
                            Loosen filters
                          </Button>
                        </span>
                      </AlertDescription>
                    </Alert>
                  )}
                </>
              )}
              {!showWheel && renderResult()}
            </div>
            {(randomizerNextUp.length > 0 || nextUpFailed || !canUseCollectionSpins) && (
              <div className="mt-6">
                <RandomizerNextUpPanel
                  items={randomizerNextUp}
                  spinKeys={
                    isLoadingTargets || error || isCheckingScope
                      ? undefined
                      : new Set(selectedTargets.map(nextUpKey))
                  }
                  onClear={toggleNextUpTarget}
                  onReorder={reorderNextUp}
                  failed={nextUpFailed}
                  onRetry={retryNextUp}
                  isSaving={isSavingNextUp}
                />
              </div>
            )}
            <Accordion type="single" collapsible className="mt-4">
              <AccordionItem value="history">
                <AccordionTrigger className="font-sans text-base hover:no-underline">
                  Spin history
                </AccordionTrigger>
                <AccordionContent>
                  <SpinHistory
                    userId={userId}
                    canUseDiamond={canUseDiamond}
                    canUseColoring={canUseColoring}
                    disableScrollArea
                  />
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </section>
          {showFilters &&
            !useEmptyLayout &&
            !singleMatch &&
            (isLoadingTargets || stats.hasTargets) && (
              <section aria-label="Choose items" className="min-w-0">
                {targetSelector}
              </section>
            )}
        </div>
      </div>
    </MainLayout>
  );
}

export default function ProjectRandomizer() {
  const { user } = useAuth();
  const { key, search, state } = useLocation();
  const enteredWithCollection = new URLSearchParams(search).has('collection');
  const origin = (state as { fromCollection?: unknown } | null)?.fromCollection;
  const fromCollection =
    enteredWithCollection &&
    collectionsEnabled() &&
    typeof origin === 'string' &&
    /^[a-zA-Z0-9]{15}$/.test(origin) &&
    new URLSearchParams(search).getAll('collection').includes(origin)
      ? origin
      : undefined;

  return (
    <ProjectRandomizerSession
      key={JSON.stringify([user?.id, key])}
      userId={user?.id}
      fromCollection={fromCollection}
      backToCollections={enteredWithCollection && collectionsEnabled()}
    />
  );
}
