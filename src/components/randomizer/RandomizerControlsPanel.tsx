import { useId, useState, type Ref } from 'react';
import { SlidersHorizontal } from 'lucide-react';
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
  count: number | null;
  highlightFilters?: boolean;
  mode: WheelMode;
  eligibility: RandomizerEligibility;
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
}: {
  controlRef: Ref<HTMLDivElement>;
  value: string[] | null;
  onChange: (value: string[] | null) => void;
}) {
  return (
    <div ref={controlRef} className="min-w-0 scroll-my-24 md:col-start-1 md:row-start-1">
      <CollectionFilter value={value} onChange={onChange} />
    </div>
  );
}

export function RandomizerControlsPanel({
  count,
  highlightFilters,
  mode,
  eligibility,
  onEligibilityChange,
  onResetEligibility,
}: RandomizerControlsPanelProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const groups = [
    {
      mode: 'diamond',
      key: 'diamondStatuses',
      legend: 'Kits',
      options: DIAMOND_STATUS_OPTIONS,
    },
    {
      mode: 'coloring-book',
      key: 'bookStatuses',
      legend: 'Coloring books',
      options: BOOK_STATUS_OPTIONS,
    },
    {
      mode: 'coloring-page',
      key: 'pageStatuses',
      legend: 'Coloring pages',
      options: PAGE_STATUS_OPTIONS,
    },
  ] as const;
  const visibleGroups = groups.filter(group =>
    mode === 'all' ? group.mode !== 'coloring-book' : group.mode === mode
  );

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <p role="status" className="font-semibold">
          {count === null
            ? null
            : count === 1
              ? '1 item matches your filters'
              : `${count || 'No'} items match your filters`}
        </p>
        <Button
          type="button"
          variant={open ? 'secondary' : highlightFilters ? 'default' : 'outline'}
          size="touch"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal aria-hidden /> Filters
        </Button>
      </div>
      <div
        id={panelId}
        hidden={!open}
        className="bg-card/50 border-border/60 mt-2 rounded-2xl border p-3"
      >
        <div className={cn('grid gap-3', visibleGroups.length > 1 && 'grid-cols-2')}>
          {visibleGroups.map(({ key: statusKey, options: statusOptions, legend }) => (
            <fieldset key={statusKey} className="min-w-0">
              <legend className="text-foreground text-sm font-semibold">{legend}</legend>
              <div>
                {statusOptions.map(option => (
                  <label
                    key={option.value}
                    className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium"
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
        </div>
        <Button
          type="button"
          variant="link"
          size="sm"
          className="min-h-11 px-0"
          onClick={onResetEligibility}
        >
          Reset filters
        </Button>
      </div>
    </div>
  );
}
