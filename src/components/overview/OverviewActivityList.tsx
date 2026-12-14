import { useState } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { OverviewActivityRow } from './OverviewActivityRow';
import type { OverviewCraftFilter, OverviewFeedItem } from '@/services/pocketbase/overview.service';

interface OverviewActivityListProps {
  items: OverviewFeedItem[];
  hasFeatured?: boolean;
  activeCraftFilter: OverviewCraftFilter;
  firstProjectCraft?: OverviewCraftFilter;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

const EMPTY_COPY: Record<OverviewCraftFilter, string> = {
  all: 'Nothing is in progress right now.',
  diamond: 'No diamond paintings are active right now.',
  coloring: 'No coloring pages in progress right now.',
};

export function OverviewActivityList({
  items,
  hasFeatured,
  activeCraftFilter,
  firstProjectCraft,
  isLoading,
  isError,
  onRetry,
}: OverviewActivityListProps) {
  const compact = useIsMobile();
  const [expanded, setExpanded] = useState(
    () => window.history.state?.expandedHomeCraft === activeCraftFilter
  );
  function toggleExpanded() {
    window.history.replaceState(
      { ...window.history.state, expandedHomeCraft: expanded ? null : activeCraftFilter },
      ''
    );
    setExpanded(!expanded);
  }
  const collapsible = compact && items.length > 4;
  if (isLoading) {
    return (
      <div className="border-border/60 border-y" role="status" aria-busy="true" aria-live="polite">
        <span className="sr-only">Loading activity</span>
        {[1, 2, 3, 4].map(index => (
          <div key={index} className="border-border/60 grid gap-3 border-b py-4 last:border-b-0">
            <Skeleton className="h-16 w-full" />
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="border-border/60 space-y-4 border-y py-10 text-center">
        <div className="space-y-2">
          <h3 className="text-foreground text-lg font-semibold">Unable to load Home</h3>
          <p className="text-muted-foreground mx-auto max-w-md text-sm">
            There was a problem loading your active projects. Please try again.
          </p>
        </div>
        <Button type="button" variant="glass" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }

  if (firstProjectCraft && items.length === 0) {
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {firstProjectCraft !== 'coloring' && (
          <Button asChild className="min-h-11">
            <Link to="/projects/new">Add your first kit</Link>
          </Button>
        )}
        {firstProjectCraft !== 'diamond' && (
          <Button asChild className="min-h-11">
            <Link to="/projects/new?craft=coloring">Add your first book</Link>
          </Button>
        )}
      </div>
    );
  }

  if (!items.length && hasFeatured)
    return <p className="text-muted-foreground py-4">No other projects in progress.</p>;
  if (items.length === 0) {
    return (
      <div className="border-border/60 border-y py-10 text-center">
        <p className="text-muted-foreground">{EMPTY_COPY[activeCraftFilter]}</p>
        <Button asChild variant="glass" className="mt-4">
          <Link to="/dashboard">Browse your library</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="@container/activity">
      <div className="text-muted-foreground border-border/60 hidden grid-cols-[minmax(0,1fr)_8rem_4.5rem] gap-3 border-b pb-3 text-xs font-semibold @min-[36rem]/activity:grid">
        <span>Project</span>
        <span>Last activity</span>
        <span className="sr-only">Open project</span>
      </div>
      <ul className="border-border/60 border-b">
        {(collapsible && !expanded ? items.slice(0, 4) : items).map(item => (
          <OverviewActivityRow key={item.key} item={item} />
        ))}
      </ul>
      {collapsible && (
        <Button
          type="button"
          className="mt-2 w-full"
          variant="ghost"
          aria-expanded={expanded}
          onClick={toggleExpanded}
        >
          {expanded ? 'Show less' : `Show all (${items.length})`}
        </Button>
      )}
    </div>
  );
}
