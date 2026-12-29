import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Lightbulb } from 'lucide-react';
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
import { countUnit } from '@/utils/countUnit';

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
      title: 'No coloring books match these filters.',
      body: 'Add a coloring book or loosen the status filters to make one eligible.',
      ctaLabel: 'Add coloring book',
      ctaHref: '/projects/new?craft=coloring',
    };
  }

  if (mode === 'coloring-page') {
    return {
      title: 'No coloring pages match these filters.',
      body: 'Add pages to a coloring book or loosen the status filters to make one eligible.',
      ctaLabel: 'Open coloring library',
      ctaHref: '/coloring',
    };
  }

  return {
    title: 'No diamond paintings match these filters.',
    body: 'Nothing to choose from yet. Add a project or change the filters.',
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
      <div className="bg-muted/70 aspect-square w-full max-w-72 animate-pulse rounded-full" />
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
    lastSpinResult,
    lastSpinMetadata,
    sectionDraft,
    stats,
    isLoadingTargets,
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
  const kitCount = mixed ? selectedTargets.filter(target => target.mode === 'diamond').length : 0;
  const pageCount = selectedTargets.length - kitCount;
  const selectorTitle = getSelectorTitle(mode);
  const spinLabel = canUseCollectionSpins && lastSpinResult ? 'Spin again' : getSpinLabel(mode);
  const emptyCopy = getEmptyCopy(mode);
  const statusFilters = React.useRef<HTMLFieldSetElement>(null);
  const collectionControl = React.useRef<HTMLDivElement>(null);
  const openCollectionPicker = () => collectionControl.current?.querySelector('button')?.click();
  const noSelectionCopy = getNoSelectionCopy(mode);
  const scopeUnavailable = scopeState === 'unavailable';
  const hasLoadedTargetsSuccessfully = !isLoadingTargets && !error && !scopeUnavailable;
  const unit =
    mode === 'all'
      ? 'item'
      : mode === 'diamond'
        ? 'kit'
        : mode === 'coloring-page'
          ? 'page'
          : 'book';
  const collectionSummary = scopeUnavailable
    ? 'Collection unavailable'
    : isLoadingTargets || isCheckingScope
      ? 'Checking collection items…'
      : scopeState === 'empty-selection'
        ? 'No collections selected'
        : directResult
          ? '1 matching item'
          : stats.totalTargets > 0
            ? `${stats.selectedCount} of ${stats.totalTargets} ${countUnit(stats.totalTargets, unit)} on the wheel`
            : `No ${countUnit(0, unit)} on the wheel`;
  const hasNoTargets = hasLoadedTargetsSuccessfully && !stats.hasTargets;
  const hasNoSelection = hasLoadedTargetsSuccessfully && stats.hasTargets && !stats.hasSelection;
  const showChooseMore = hasLoadedTargetsSuccessfully && stats.selectedCount === 1;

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
              : 'gap-8 md:grid-cols-2 xl:gap-12'
          )}
        >
          {canUseCollectionSpins && (
            <RandomizerCollectionControl
              controlRef={collectionControl}
              value={collectionIds}
              onChange={setCollectionIds}
              summary={collectionSummary}
            />
          )}
          <section
            aria-label="Make a pick"
            className={cn(
              'min-w-0',
              canUseCollectionSpins
                ? 'sm:col-start-2 sm:row-span-2 sm:row-start-1'
                : 'md:order-last'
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
                  {kitCount > 0 && pageCount > 0 && (
                    <p className="text-muted-foreground mb-3 text-sm font-medium" role="status">
                      {kitCount} {countUnit(kitCount, 'kit')} and {pageCount}{' '}
                      {countUnit(pageCount, 'page')}
                    </p>
                  )}
                  {(!isScoped || (stats.hasSelection && !directResult)) && (
                    <RandomizerWheel
                      sessionKey={spinSessionKey}
                      targets={selectedTargets}
                      onSpinComplete={handleSpinComplete}
                      beforeSpin={beforeSpin}
                      compact={canUseCollectionSpins}
                      disabled={!stats.canSpin || isCreatingSpin}
                      spinLabel={spinLabel}
                    />
                  )}

                  {showChooseMore && !isScoped && (
                    <Button
                      type="button"
                      variant="glass"
                      size="touch"
                      className="mt-5 min-w-50"
                      onClick={() => {
                        statusFilters.current?.focus({ preventScroll: true });
                        statusFilters.current?.scrollIntoView({ block: 'nearest' });
                      }}
                    >
                      <ArrowLeft aria-hidden="true" className="-rotate-90 md:rotate-0" />
                      Choose more {selectorTitle.toLowerCase()}
                    </Button>
                  )}

                  {hasNoTargets && isScoped && (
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
                              : `No eligible ${countUnit(0, unit)} match these filters.`}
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
                    <Alert className="mt-6 max-w-lg text-left">
                      <Lightbulb className="size-4" />
                      <AlertDescription>
                        <span className="block font-medium">{emptyCopy.title}</span>
                        <span className="mt-1 block">{emptyCopy.body}</span>
                        <span className="mt-3 flex flex-wrap gap-2">
                          <Button variant="glass" size="sm" asChild>
                            <Link to={emptyCopy.ctaHref}>{emptyCopy.ctaLabel}</Link>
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
              <RandomizerResultPanel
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
                  lastSpinMetadata?.collectionNames ?? selectedCollections.map(item => item.name)
                }
                onClear={directResult ? undefined : clearLastResult}
              />
            </div>
            {(randomizerNextUp.length > 0 || nextUpFailed || !canUseCollectionSpins) && (
              <div className="mt-6">
                <RandomizerNextUpPanel
                  items={randomizerNextUp}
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
          {!scopeUnavailable && scopeState !== 'empty-selection' && (
            <section
              aria-label="Choose items"
              className={cn(
                'min-w-0 space-y-6',
                canUseCollectionSpins && 'sm:col-start-1 sm:row-start-2'
              )}
            >
              <RandomizerControlsPanel
                statusRef={statusFilters}
                mode={mode}
                eligibility={eligibility}
                compact={canUseCollectionSpins}
                onEligibilityChange={updateEligibility}
                onResetEligibility={resetEligibility}
              />
              {(!isScoped || isLoadingTargets || stats.hasTargets) && targetSelector}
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
