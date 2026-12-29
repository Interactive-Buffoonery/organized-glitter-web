import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { Pin, Shuffle, X } from 'lucide-react';
import { StatusPill } from '@/components/shared/StatusPill';
import { Button } from '@/components/ui/button';
import { RandomizerPreview } from './RandomizerPreview';
import { DiamondSectionHelper } from './DiamondSectionHelper';
import { RandomizerNoteDialog } from './RandomizerNoteDialog';
import {
  type RandomizerNextUpTarget,
  type RandomizerSection,
  type RandomizerTarget,
} from '@/types/randomizer';

type RandomizerNoteAction = {
  onSave: (content: string) => Promise<void>;
  getDefault: () => string;
  disabled?: boolean;
  isSaving?: boolean;
};

type PagePickerAction = {
  onPick: (target: RandomizerTarget) => Promise<void>;
  isPicking?: boolean;
  error?: string | null;
  errorReason?: string | null;
};

type NextUpAction = {
  replaces?: boolean;
  target?: RandomizerNextUpTarget | null;
  onToggle: (target: RandomizerTarget) => void | Promise<void>;
  isSaving?: boolean;
};

interface RandomizerResultPanelProps {
  target: RandomizerTarget | null;
  singleMatch: boolean;
  wheelActions?: React.ReactNode;
  generation?: number | null;
  section: RandomizerSection | null;
  onSectionChange: (section: RandomizerSection) => void | Promise<void>;
  progressNote: RandomizerNoteAction;
  randomizerNote?: RandomizerNoteAction;
  pagePicker?: PagePickerAction;
  nextUp?: NextUpAction;
  collectionNames?: string[];
  onClear?: () => void;
}

function ResultHeader({
  target,
  collectionNames,
  onClear,
  singleMatch,
  headingRef,
}: {
  target: RandomizerTarget;
  collectionNames?: string[];
  onClear?: () => void;
  singleMatch: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      {target.imageUrl && (
        <PrivateFileImage
          src={target.imageUrl}
          alt=""
          className="size-16 shrink-0 rounded-lg object-cover sm:size-20"
        />
      )}
      <div className="min-w-0 flex-1 break-words">
        {collectionNames?.length ? (
          <p className="text-primary text-sm font-semibold">{collectionNames.join(', ')}</p>
        ) : null}
        <h2 ref={headingRef} tabIndex={-1} className="text-foreground mt-1 text-xl font-semibold">
          <Link className="decoration-primary/50 underline underline-offset-4" to={target.href}>
            {target.title}
          </Link>
        </h2>
        {singleMatch && (
          <div className="mt-1">
            <StatusPill
              label={target.statusLabel}
              dotClassName={target.statusDotClassName ?? 'bg-muted-foreground'}
            />
          </div>
        )}
        {target.subtitle && <p className="text-muted-foreground mt-1 text-sm">{target.subtitle}</p>}
      </div>
      {onClear && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClear}
          aria-label="Clear result"
        >
          <X className="size-4" />
        </Button>
      )}
    </div>
  );
}

function ResultActions({ target, nextUp }: { target: RandomizerTarget; nextUp?: NextUpAction }) {
  const isSavedNextUp =
    nextUp?.target?.id === target.id && nextUp.target.targetType === target.targetType;
  return (
    <div className="flex w-full flex-wrap gap-2 lg:w-auto">
      <RandomizerPreview key={target.targetType + target.id} target={target} />
      {nextUp && (
        <Button
          type="button"
          className="flex-1 px-2 sm:flex-none sm:px-4"
          variant={isSavedNextUp ? 'secondary' : 'outline'}
          onClick={() => nextUp.onToggle(target)}
          disabled={nextUp.isSaving}
          aria-pressed={isSavedNextUp}
        >
          <Pin className="hidden size-4 min-[360px]:block" />
          {isSavedNextUp
            ? 'Unpin from Next up'
            : nextUp.replaces
              ? 'Replace next up'
              : 'Pin to Next up'}
        </Button>
      )}
    </div>
  );
}

function ColoringBookResultDetails({
  target,
  pagePicker,
  focusWithin,
}: {
  target: RandomizerTarget;
  pagePicker: PagePickerAction;
  focusWithin: RefObject<boolean>;
}) {
  return (
    <div
      className="border-border/60 space-y-3 border-t pt-4"
      onFocusCapture={() => {
        focusWithin.current = true;
      }}
      onBlurCapture={event => {
        if (event.relatedTarget) focusWithin.current = false;
      }}
    >
      <div className="space-y-1">
        <h3 className="text-foreground text-sm font-semibold">Pick a page too?</h3>
        <p className="text-muted-foreground text-sm">{target.title} only</p>
        <p className="text-muted-foreground text-sm">Eligible: Any unfinished page</p>
      </div>
      <Button
        type="button"
        variant="glass"
        size="sm"
        onClick={() => pagePicker.onPick(target)}
        disabled={pagePicker.isPicking}
      >
        <Shuffle className="mr-2 size-4" />
        {pagePicker.isPicking ? 'Picking…' : 'Pick a page'}
      </Button>
      {pagePicker.error && (
        <p
          role="alert"
          data-reason={pagePicker.errorReason ?? 'page_pick_failed'}
          className="text-destructive-text text-sm"
        >
          {pagePicker.error}
        </p>
      )}
    </div>
  );
}

function ColoringPageResultDetails({ randomizerNote }: { randomizerNote: RandomizerNoteAction }) {
  return (
    <div className="border-border/60 border-t pt-4">
      <RandomizerNoteDialog
        defaultContent={randomizerNote.getDefault()}
        onSave={randomizerNote.onSave}
        disabled={randomizerNote.disabled}
        isSaving={randomizerNote.isSaving}
      />
    </div>
  );
}

export function RandomizerResultPanel({
  target,
  section,
  singleMatch,
  wheelActions,
  generation,
  onSectionChange,
  progressNote,
  randomizerNote,
  pagePicker,
  nextUp,
  collectionNames,
  onClear,
}: RandomizerResultPanelProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const winner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (generation != null && window.matchMedia('(max-width: 1023px)').matches) {
      winner.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [generation]);
  const pagePickerHasFocus = useRef(false);
  useLayoutEffect(() => {
    if (
      pagePickerHasFocus.current &&
      target?.targetType === 'coloring_page' &&
      document.activeElement === document.body
    ) {
      headingRef.current?.focus();
    }
    pagePickerHasFocus.current = false;
  }, [target?.id, target?.targetType]);

  if (!target) return wheelActions ?? null;

  return (
    <div className="border-border/60 w-full max-w-xl space-y-4 border-t pt-4 first:mt-6">
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {pagePicker?.isPicking
          ? 'Picking a page…'
          : target.targetType === 'coloring_page'
            ? `Selected page: ${target.title}`
            : ''}
      </p>
      <div ref={winner} className="scroll-mb-24 space-y-4">
        <ResultHeader
          collectionNames={collectionNames}
          target={target}
          onClear={onClear}
          singleMatch={singleMatch}
          headingRef={headingRef}
        />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <ResultActions target={target} nextUp={nextUp} />
          {wheelActions}
        </div>
      </div>

      {target.targetType === 'diamond_project' && (
        <DiamondSectionHelper
          key={`${target.targetType}:${target.id}`}
          target={target}
          section={section}
          onSectionChange={onSectionChange}
        />
      )}

      {target.targetType === 'diamond_project' && (
        <RandomizerNoteDialog
          defaultContent={progressNote.getDefault()}
          triggerLabel="Save progress note"
          title="Save progress note"
          description="Add an optional progress note to the selected diamond painting."
          textareaLabel="Progress note"
          onSave={progressNote.onSave}
          key={target.id}
          disabled={progressNote.disabled}
          isSaving={progressNote.isSaving}
        />
      )}

      {target.targetType === 'coloring_book' && pagePicker && (
        <ColoringBookResultDetails
          target={target}
          pagePicker={pagePicker}
          focusWithin={pagePickerHasFocus}
        />
      )}

      {target.targetType === 'coloring_page' && randomizerNote && (
        <ColoringPageResultDetails key={target.id} randomizerNote={randomizerNote} />
      )}
    </div>
  );
}
