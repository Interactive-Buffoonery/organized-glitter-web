import { cn } from '@/lib/utils';

const TEXT_LINK_CLASSES =
  'text-foreground decoration-primary/50 hover:decoration-primary text-sm font-medium underline decoration-2 underline-offset-4 transition-colors focus-visible:ring-ring/50 focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:outline-none';

interface ResultsSummaryBarProps {
  totalItems: number;
  /** When true, totalItems is a lower bound (PocketBase's skipTotal path). Render a "+" suffix. */
  totalItemsIsEstimate?: boolean;
  isLoading: boolean;
  showCount?: boolean;
  activeFilterCount: number;
  activeFilterLabel: string | null;
  onClearAll: () => void;
}

const ResultsSummaryBar = ({
  totalItems,
  totalItemsIsEstimate = false,
  isLoading,
  showCount = true,
  activeFilterCount,
  activeFilterLabel,
  onClearAll,
}: ResultsSummaryBarProps) => {
  const countLabel = isLoading
    ? 'Loading projects…'
    : `${totalItems.toLocaleString()}${totalItemsIsEstimate ? '+' : ''} ${totalItems === 1 ? 'project' : 'projects'}`;

  return (
    <div
      className={cn(
        'text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 border-b text-sm max-lg:min-h-11 lg:pb-3',
        !activeFilterCount && 'max-lg:sr-only'
      )}
      role="status"
      aria-live="polite"
    >
      {showCount && <span className="text-foreground font-medium">{countLabel}</span>}

      {activeFilterLabel && (
        <>
          <span className="hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="min-w-0 truncate max-sm:sr-only">{activeFilterLabel}</span>
        </>
      )}
      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={onClearAll}
          className={cn(TEXT_LINK_CLASSES, 'ml-auto max-lg:min-h-11')}
        >
          Clear filters
        </button>
      )}
    </div>
  );
};

export default ResultsSummaryBar;
