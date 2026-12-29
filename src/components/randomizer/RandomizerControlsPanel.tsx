import type { ReactNode, Ref } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { CollectionFilter } from '@/features/collections/CollectionFilter';
import { cn } from '@/lib/utils';
import {
  RANDOMIZER_MODE_LABELS,
  type RandomizerEligibility,
  type WheelMode,
} from '@/types/randomizer';

interface RandomizerControlsPanelProps {
  statusRef: React.Ref<HTMLFieldSetElement>;
  mode: WheelMode;
  eligibility: RandomizerEligibility;
  compact?: boolean;
  onEligibilityChange: (patch: Partial<RandomizerEligibility>) => void;
  onResetEligibility: () => void;
}

const DIAMOND_STATUS_OPTIONS = [
  { value: 'progress', label: 'In progress' },
  { value: 'kitted', label: 'Kitted up' },
  { value: 'onhold', label: 'On hold' },
];

const BOOK_STATUS_OPTIONS = [
  { value: 'purchased', label: 'Purchased' },
  { value: 'in_stash', label: 'In library' },
  { value: 'in_progress', label: 'In progress' },
];

const PAGE_STATUS_OPTIONS = [
  { value: 'not_started', label: 'Not started' },
  { value: 'palette_chosen', label: 'Palette chosen' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'on_hold', label: 'On hold' },
];

function toggleValue(values: string[], value: string): string[] {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

export function RandomizerCraftSelector({
  mode,
  canUseDiamond,
  canUseColoring,
  canUseBooks = true,
  onModeChange,
}: {
  mode: WheelMode;
  canUseDiamond: boolean;
  canUseColoring: boolean;
  canUseBooks?: boolean;
  onModeChange: (mode: WheelMode) => void;
}) {
  const modes: WheelMode[] = !canUseBooks
    ? ['all', 'diamond', 'coloring-page']
    : (['diamond', 'coloring-book', 'coloring-page'] as const).filter(value =>
        value === 'diamond' ? canUseDiamond : canUseColoring
      );

  return (
    <div role="group" aria-label="Craft" className="border-border/60 mb-6 flex border-b">
      {modes.map(value => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => onModeChange(value)}
          className={cn(
            'focus-visible:ring-ring/50 min-h-11 min-w-0 flex-1 border-b-2 px-2 py-3 text-sm font-semibold whitespace-normal focus-visible:ring-[3px] disabled:opacity-50 sm:flex-none sm:px-4',
            mode === value
              ? 'border-primary text-primary'
              : 'text-muted-foreground hover:text-foreground border-transparent'
          )}
        >
          {value === 'all'
            ? 'All crafts'
            : canUseBooks
              ? RANDOMIZER_MODE_LABELS[value]
              : value === 'diamond'
                ? 'Kits'
                : 'Pages'}
        </button>
      ))}
    </div>
  );
}

export function RandomizerCollectionControl({
  controlRef,
  value,
  onChange,
  summary,
}: {
  controlRef: Ref<HTMLDivElement>;
  value: string[] | null;
  onChange: (value: string[] | null) => void;
  summary: ReactNode;
}) {
  return (
    <div ref={controlRef} className="min-w-0 scroll-my-24 md:col-start-1 md:row-start-1">
      <CollectionFilter value={value} onChange={onChange} summary={summary} />
    </div>
  );
}

export function RandomizerControlsPanel({
  statusRef,
  mode,
  eligibility,
  compact = false,
  onEligibilityChange,
  onResetEligibility,
}: RandomizerControlsPanelProps) {
  const groups = [
    {
      mode: 'diamond',
      key: 'diamondStatuses',
      legend: mode === 'all' ? 'Kit status' : 'Project status',
      options: DIAMOND_STATUS_OPTIONS,
      noun: 'projects',
    },
    {
      mode: 'coloring-book',
      key: 'bookStatuses',
      legend: 'Book status',
      options: BOOK_STATUS_OPTIONS,
      noun: 'books',
    },
    {
      mode: 'coloring-page',
      key: 'pageStatuses',
      legend: 'Page status',
      options: PAGE_STATUS_OPTIONS,
      noun: 'pages',
    },
  ] as const;
  const visibleGroups = groups.filter(group =>
    mode === 'all' ? group.mode !== 'coloring-book' : group.mode === mode
  );

  return (
    <div
      className={cn(
        'relative flex flex-col items-start gap-2',
        compact && 'border-border/60 border-b pb-3'
      )}
    >
      {visibleGroups.map(({ key: statusKey, options: statusOptions, legend, noun }, index) => (
        <fieldset
          key={statusKey}
          ref={index === 0 ? statusRef : undefined}
          tabIndex={-1}
          className="focus:outline-ring scroll-my-24 space-y-2 rounded-lg focus:outline-2 focus:outline-offset-4"
        >
          <legend className="text-foreground text-sm font-semibold">{legend}</legend>
          {!compact && (
            <p className="text-muted-foreground text-sm">Include {noun} with these statuses.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {statusOptions.map(option => (
              <label
                key={option.value}
                className="flex min-h-11 cursor-pointer items-center gap-2 pr-4 text-sm font-medium"
              >
                <Checkbox
                  checked={eligibility[statusKey].includes(option.value)}
                  onCheckedChange={() =>
                    onEligibilityChange({
                      [statusKey]: toggleValue(eligibility[statusKey], option.value),
                    } as Partial<RandomizerEligibility>)
                  }
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <Button
        type="button"
        variant="link"
        size="sm"
        className={cn('px-0', compact && 'absolute -top-3 right-0')}
        onClick={onResetEligibility}
      >
        Reset filters
      </Button>
    </div>
  );
}
