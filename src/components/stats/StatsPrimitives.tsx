import { useId, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import { ChevronDown, ChevronRight, Grid3x3, Highlighter } from 'lucide-react';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import SegmentedControl from '@/components/shared/SegmentedControl';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, formatStatsNumber } from '@/lib/utils';
import type { StatsMonthFinish, StatsTopListGroup } from '@/types/stats';
import { countUnit } from '@/utils/countUnit';
import {
  completionAxisMax,
  formatFinishDuration,
  readableCounts,
  type CraftCounts,
  type CraftVisibility,
} from '@/utils/stats';

const coloringBarClass =
  'palette-selected bg-secondary text-secondary-foreground ring-primary ring-1 ring-inset';

export type CraftScope = 'all' | 'diamond' | 'coloring';

interface StatsScopeControlProps {
  value: CraftScope;
  onValueChange: (value: CraftScope) => void;
  canUseDiamond: boolean;
  canUseColoring: boolean;
}

export function StatsScopeControl({
  value,
  onValueChange,
  canUseDiamond,
  canUseColoring,
}: StatsScopeControlProps) {
  const options = [
    canUseDiamond && canUseColoring
      ? {
          value: 'all' as const,
          label: 'All crafts',
        }
      : null,
    canUseDiamond
      ? {
          value: 'diamond' as const,
          label: 'Diamond paintings',
        }
      : null,
    canUseColoring
      ? {
          value: 'coloring' as const,
          label: 'Coloring',
        }
      : null,
  ].filter(option => option !== null);

  return (
    <SegmentedControl
      variant="glass"
      ariaLabel="Craft scope"
      value={value}
      onValueChange={onValueChange}
      className="w-full flex-wrap gap-1 max-[350px]:gap-0.5 min-[576px]:w-auto"
      buttonClassName="min-h-11 flex-auto px-2 leading-tight whitespace-nowrap max-[405px]:px-1 max-[350px]:text-[13px] sm:px-3"
      options={options}
    />
  );
}

interface StatsInlineRetryProps {
  title: string;
  onRetry: () => void;
  description?: string;
  className?: string;
}

export function StatsInlineRetry({
  title,
  description,
  onRetry,
  className,
}: StatsInlineRetryProps) {
  return (
    <div
      className={cn(
        'border-destructive/25 bg-destructive/5 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between',
        className
      )}
    >
      <div>
        <p className="text-foreground text-sm font-semibold">{title}</p>
        {description ? <p className="text-muted-foreground mt-1 text-sm">{description}</p> : null}
      </div>
      <Button type="button" variant="glass" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function StatsRegionSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-7 w-48" />
      <Skeleton className="h-[280px] w-full rounded-xl" />
      <div className="grid gap-5 md:grid-cols-2">
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    </div>
  );
}

interface StatsEmptyStateProps {
  title: string;
  description?: string;
}

export function StatsEmptyState({ title, description }: StatsEmptyStateProps) {
  return (
    <div className="border-border/70 bg-background/35 rounded-xl border border-dashed p-5">
      <p className="text-foreground text-sm font-semibold">{title}</p>
      {description ? <p className="text-muted-foreground mt-1 text-sm">{description}</p> : null}
    </div>
  );
}

interface DefinitionTermProps {
  children: ReactNode;
  definition: string;
}

export function DefinitionTerm({ children, definition }: DefinitionTermProps) {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-describedby={isOpen ? id : undefined}
        className="decoration-primary/45 hover:text-foreground focus-visible:ring-ring rounded-sm underline decoration-dotted underline-offset-4 focus-visible:ring-2 focus-visible:outline-none"
        onClick={event => {
          event.currentTarget.focus();
          setIsOpen(true);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') setIsOpen(false);
        }}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
      >
        {children}
      </button>
      <span
        id={id}
        role="tooltip"
        aria-live="polite"
        className={cn(
          'border-border bg-popover text-popover-foreground absolute bottom-full left-0 z-20 mb-2 w-56 rounded-lg border px-3 py-2 text-left text-xs shadow-lg',
          !isOpen && 'sr-only'
        )}
      >
        {definition}
      </span>
    </span>
  );
}

const FOCUS_RING =
  'focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none';

interface StatsSelectProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onValueChange: (value: T) => void;
  className?: string;
  ref?: Ref<HTMLSelectElement>;
}

export function StatsSelect<T extends string>({
  label,
  value,
  options,
  onValueChange,
  className,
  ref,
}: StatsSelectProps<T>) {
  return (
    <span className="relative inline-flex items-center">
      <select
        ref={ref}
        aria-label={label}
        value={value}
        onChange={event => onValueChange(event.target.value as T)}
        className={cn(
          'text-foreground min-h-11 cursor-pointer appearance-none rounded-md border-0 bg-transparent py-0 pr-[23px] pl-1.5 text-right font-[650]',
          FOCUS_RING,
          className
        )}
      >
        {options.map(option => (
          <option key={option.value} value={option.value} className="bg-background">
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-0 size-4" />
    </span>
  );
}

export function StatsLegend({
  counts,
  show,
  isLoading,
}: {
  counts: CraftCounts;
  show: CraftVisibility;
  isLoading?: boolean;
}) {
  const keys = (['diamond', 'coloring'] as const).filter(craft => show[craft]);
  if (isLoading) return <Skeleton className="h-8 w-64 max-w-full" />;
  if (!keys.length) return null;
  return (
    <div
      role="group"
      aria-label="Completed totals"
      className="text-[21px] leading-normal max-[575px]:text-[clamp(14px,4.4vw,19px)]"
    >
      {keys.map((craft, index) => {
        const count = counts[craft];
        const diamond = craft === 'diamond';
        return (
          <span key={craft} className="inline-block">
            {keys.length > 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  'mr-1 inline-block size-[0.75em] rounded-[3px]',
                  diamond ? 'bg-primary' : coloringBarClass
                )}
              />
            )}
            <strong className="text-link text-[1.2em] font-semibold tabular-nums">
              {formatStatsNumber(count)}
            </strong>{' '}
            {countUnit(count, diamond ? 'diamond painting' : 'coloring page')}
            {index < keys.length - 1 ? ', ' : ''}
          </span>
        );
      })}
    </div>
  );
}

const NARROW_SCREEN = '(max-width: 575px)';

function subscribeToNarrowScreen(onChange: () => void) {
  const query = window.matchMedia(NARROW_SCREEN);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function useNarrowScreen() {
  return useSyncExternalStore(
    subscribeToNarrowScreen,
    () => window.matchMedia(NARROW_SCREEN).matches,
    () => false
  );
}

export interface CompletionColumn {
  key: string;
  label: string;
  name: string;
  counts: CraftCounts;
}

interface CompletionChartProps {
  label: string;
  columns: readonly CompletionColumn[];
  show: CraftVisibility;
  selectedKey?: string;
  splitOnNarrowScreen?: boolean;
  onSelect: (key: string) => void;
}

export function CompletionChart({
  label,
  columns,
  show,
  selectedKey,
  splitOnNarrowScreen,
  onSelect,
}: CompletionChartProps) {
  const isNarrow = useNarrowScreen();
  const max = completionAxisMax(
    columns.flatMap(column => [
      show.diamond ? column.counts.diamond : 0,
      show.coloring ? column.counts.coloring : 0,
    ])
  );
  const chunkSize = isNarrow ? (splitOnNarrowScreen ? 6 : 5) : 12;
  const axisWidth = `max(15px, ${formatStatsNumber(max).length}ch)`;
  const scales: CompletionColumn[][] = [];
  for (let start = 0; start < columns.length; start += chunkSize) {
    scales.push(columns.slice(start, start + chunkSize));
  }
  const barHeight = (value: number) => `${(100 * value) / max}%`;

  return (
    <div
      role="group"
      aria-label={label}
      className="my-[22px] mb-7 grid gap-[22px] max-[575px]:my-[17px] max-[575px]:mb-[22px] min-[761px]:mt-7"
    >
      {scales.map(scale => (
        <div
          key={scale[0]?.key}
          className="relative isolate text-[13px] tabular-nums"
          style={{ paddingLeft: `calc(${axisWidth} + ${isNarrow ? 5 : 7}px)` }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 bottom-8 -z-1 flex flex-col justify-between max-[575px]:bottom-[30px]"
          >
            {[max, max / 2, 0].map(tick => (
              <div
                key={tick}
                className="text-muted-foreground flex h-0 items-center gap-[7px] text-[13px] max-[575px]:gap-[5px]"
              >
                <span className="text-right" style={{ width: axisWidth }}>
                  {formatStatsNumber(tick)}
                </span>
                <span className="border-border flex-1 border-t" />
              </div>
            ))}
          </div>
          <div
            className="grid"
            style={{ gridTemplateColumns: `repeat(${scale.length}, minmax(0, 1fr))` }}
          >
            {scale.map(column => {
              const description = `${column.name}: ${readableCounts(column.counts, show, true)}`;
              return (
                <button
                  key={column.key}
                  type="button"
                  aria-label={description}
                  title={description}
                  aria-pressed={selectedKey === undefined ? undefined : column.key === selectedKey}
                  onClick={() => onSelect(column.key)}
                  className={cn(
                    'group before:bg-primary/9 relative flex h-[196px] min-w-0 cursor-pointer flex-col items-center justify-end rounded-[9px] before:absolute before:inset-[-10px_2px_-3px] before:-z-1 before:rounded-[10px] before:opacity-0 hover:before:opacity-100 aria-pressed:before:opacity-100 max-[575px]:h-[110px] max-[575px]:before:inset-[-7px_2px_-2px]',
                    FOCUS_RING
                  )}
                >
                  <span className="flex h-[164px] w-full items-end justify-center gap-[3px] max-[575px]:h-20">
                    {show.diamond ? (
                      <span
                        className="bg-primary block w-[clamp(7px,21%,22px)] rounded-t-[4px]"
                        style={{ height: barHeight(column.counts.diamond) }}
                      />
                    ) : null}
                    {show.coloring ? (
                      <span
                        className={cn(
                          'block w-[clamp(7px,21%,22px)] rounded-t-[16px]',
                          coloringBarClass
                        )}
                        style={{ height: barHeight(column.counts.coloring) }}
                      />
                    ) : null}
                  </span>
                  <span className="text-muted-foreground group-aria-pressed:text-link h-8 text-sm leading-8 underline-offset-4 group-aria-pressed:font-[750] group-aria-pressed:underline max-[640px]:text-xs max-[575px]:h-[30px] max-[575px]:text-[13px] max-[575px]:leading-[30px]">
                    {column.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function finishStamp(completedOn: string): string {
  const [, month, day] = completedOn.split('-').map(Number);
  const date = new Date(2000, month - 1, 1);
  return `${date.toLocaleString('en-US', { month: 'short' })} ${day}`;
}

export function FinishList({
  label,
  finishes,
}: {
  label: string;
  finishes: readonly StatsMonthFinish[];
}) {
  if (finishes.length === 0) {
    return <p className="text-muted-foreground py-7 text-sm">No finishes this month.</p>;
  }

  return (
    <ul aria-label={label} className="divide-border divide-y">
      {finishes.map(finish => {
        const frame = finish.craft === 'diamond' ? 'aspect-square' : 'aspect-[3/4]';
        const Icon = finish.craft === 'diamond' ? Grid3x3 : Highlighter;
        const duration = formatFinishDuration(finish.startedOn, finish.completedOn);
        return (
          <li
            key={`${finish.craft}-${finish.id}`}
            className="grid grid-cols-[58px_minmax(0,1fr)_auto] items-center gap-3.5 py-3 max-[575px]:grid-cols-[48px_minmax(0,1fr)_auto] max-[575px]:gap-2.5 max-[575px]:text-[15px] max-[350px]:grid-cols-[42px_minmax(0,1fr)_auto] max-[350px]:gap-2 min-[761px]:py-2.5"
          >
            {finish.imageUrl ? (
              <PrivateFileImage
                src={finish.imageUrl}
                alt=""
                loading="lazy"
                className={cn(
                  'bg-muted block w-full rounded-lg',
                  frame,
                  finish.craft === 'diamond' ? 'object-cover' : 'bg-white object-contain'
                )}
              />
            ) : (
              <span
                role="img"
                aria-label="No photo"
                className={cn(
                  'border-border bg-muted/40 text-muted-foreground grid w-full place-items-center rounded-lg border',
                  frame
                )}
              >
                <Icon aria-hidden="true" className="size-[18px]" />
              </span>
            )}
            <span className="flex min-w-0 flex-col gap-[3px]">
              <b className="leading-[1.24] font-[640] [overflow-wrap:anywhere]">{finish.title}</b>
              {finish.detail ? (
                <small className="text-muted-foreground text-sm [overflow-wrap:anywhere] max-[575px]:text-[13px] max-[350px]:text-xs">
                  {finish.detail}
                </small>
              ) : null}
            </span>
            <span className="flex flex-col items-end gap-0.5 text-sm max-[575px]:text-[13px] max-[350px]:text-xs">
              <span>{finishStamp(finish.completedOn)}</span>
              {duration ? <span className="text-muted-foreground">{duration}</span> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function FinishListSkeleton() {
  return (
    <div className="space-y-3 py-3">
      {[0, 1, 2].map(row => (
        <div key={row} className="flex items-center gap-3.5">
          <Skeleton className="size-[58px] rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}

export interface StatsDatum {
  key: string;
  term: ReactNode;
  value: ReactNode;
}

export function StatsDatumList({
  rows,
  className,
}: {
  rows: readonly StatsDatum[];
  className?: string;
}) {
  return (
    <dl className={cn('divide-border mt-1.5 divide-y', className)}>
      {rows.map(row => (
        <div key={row.key} className="flex justify-between gap-3 py-[11px] text-[15px]">
          <dt>{row.term}</dt>
          <dd className="text-right font-[610] tabular-nums">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function StatsDisclosure({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <details className="group border-border border-t">
      <summary
        className={cn(
          'hover:bg-primary/9 flex min-h-[50px] cursor-pointer list-none items-center justify-between gap-3 text-base font-[620] [&::-webkit-details-marker]:hidden',
          FOCUS_RING
        )}
      >
        {title}
        <ChevronRight
          aria-hidden="true"
          className="size-[18px] transition-transform group-open:rotate-90"
        />
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

export function StatsRankList({
  group,
  craft,
}: {
  group: StatsTopListGroup;
  craft: keyof CraftCounts;
}) {
  const rows = [
    ...group.items.filter(item => item.count > 0),
    ...(group.otherCount > 0 ? [{ id: 'other', label: 'Other', count: group.otherCount }] : []),
  ];
  if (rows.length === 0) {
    return <p className="text-muted-foreground py-4 text-sm">Nothing to group yet.</p>;
  }
  const max = Math.max(...rows.map(row => row.count));

  return (
    <ul className="divide-border mt-1.5 divide-y">
      {rows.map(row => (
        <li
          key={row.id}
          className="grid grid-cols-[1.35fr_1fr_minmax(26px,auto)] items-center gap-3 py-3 text-[15px]"
        >
          <span className="min-w-0 [overflow-wrap:anywhere]">{row.label}</span>
          <i
            aria-hidden="true"
            className={cn(
              'block h-[7px] rounded-[3px]',
              craft === 'diamond' ? 'bg-primary' : coloringBarClass
            )}
            style={{ width: `${(100 * row.count) / max}%` }}
          />
          <b className="text-right font-semibold tabular-nums">{formatStatsNumber(row.count)}</b>
        </li>
      ))}
    </ul>
  );
}
