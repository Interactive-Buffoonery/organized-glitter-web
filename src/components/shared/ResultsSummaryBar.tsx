import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCompactLibrary } from './CompactLibrary';
import type { LibraryFilter } from './libraryFilters';

interface ResultsSummaryBarProps {
  totalItems?: number;
  totalItemsIsEstimate?: boolean;
  isLoading: boolean;
  showCount?: boolean;
  singlePage?: boolean;
  item?: 'project' | 'book';
  filters: LibraryFilter[];
  viewToggle?: React.ReactNode;
  onClearAll: () => void;
}

export default function ResultsSummaryBar({
  totalItems,
  totalItemsIsEstimate = false,
  isLoading,
  showCount = true,
  singlePage,
  item = 'project',
  filters,
  viewToggle,
  onClearAll,
}: ResultsSummaryBarProps) {
  const compact = useCompactLibrary();
  const countLabel =
    isLoading || totalItems === undefined
      ? `Loading ${item}s…`
      : `${totalItems.toLocaleString()}${totalItemsIsEstimate ? '+' : ''} ${item}${totalItems === 1 ? '' : 's'}`;
  const showClear = filters.length > 1 || (!showCount && filters.length > 0);
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-1 border-b text-sm lg:gap-x-3 lg:pb-3',
        !filters.length && 'max-lg:sr-only'
      )}
    >
      {showCount && (
        <span
          role="status"
          className={cn(
            'font-medium max-lg:order-last',
            singlePage && !filters.length && 'sr-only',
            showClear ? 'max-lg:sr-only' : 'max-lg:ml-auto'
          )}
        >
          {countLabel}
        </span>
      )}
      {filters
        .filter(filter => compact || !filter.status)
        .map(filter => (
          <button
            key={filter.key}
            type="button"
            aria-label={`Remove ${filter.label} filter`}
            title={filter.label}
            className="focus-visible:ring-ring flex min-h-11 max-w-full min-w-0 items-center rounded-full focus-visible:ring-2 lg:min-h-8 pointer-coarse:min-h-11"
            onClick={filter.remove}
          >
            <span className="bg-secondary text-secondary-foreground border-primary/30 inline-flex min-w-0 items-center gap-2 rounded-full border px-3 py-1.5 font-semibold max-[360px]:gap-1 max-[360px]:px-2 max-[360px]:text-xs">
              <span className="truncate">{filter.label}</span>
              <X aria-hidden className="size-4 shrink-0" />
            </span>
          </button>
        ))}
      {showClear && (
        <button
          type="button"
          onClick={onClearAll}
          className="decoration-primary/50 hover:decoration-primary focus-visible:ring-ring/50 ml-auto font-medium underline decoration-2 underline-offset-4 focus-visible:rounded-sm focus-visible:ring-2 max-lg:min-h-11"
        >
          Clear filters
        </button>
      )}
      {!compact && viewToggle}
    </div>
  );
}
