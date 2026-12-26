import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type JournalNodeShape = 'circle' | 'diamond';

interface JournalThreadSpineProps {
  children: ReactNode;
  className?: string;
}

/**
 * Continuous vertical dashed thread spine pinned to `--thread-x` so desktop
 * and phone node markers stay aligned with the dashed line across viewports.
 */
export function JournalThreadSpine({ children, className }: JournalThreadSpineProps) {
  return (
    <div
      className={cn(
        'relative flex flex-col [--thread-x:8px] lg:[--thread-x:108px]',
        'before:border-primary/30 before:pointer-events-none before:absolute before:top-3 before:bottom-3 before:left-[var(--thread-x)] before:border-l before:border-dashed',
        className
      )}
    >
      {children}
    </div>
  );
}

interface JournalEntryRowProps {
  dateTime?: string;
  dateLabel?: string;
  dateSublabel?: string;
  nodeShape?: JournalNodeShape;
  nodeFilled?: boolean;
  children: ReactNode;
}

export function JournalEntryRow({
  dateTime,
  dateLabel,
  dateSublabel,
  nodeShape = 'circle',
  nodeFilled = false,
  children,
}: JournalEntryRowProps) {
  const isDiamond = nodeShape === 'diamond';

  return (
    <article
      data-node-shape={nodeShape}
      data-node-filled={String(nodeFilled)}
      className="group/entry relative pb-7 pl-7 last:pb-0 lg:grid lg:grid-cols-[96px_minmax(0,1fr)] lg:items-start lg:gap-7 lg:pb-9 lg:pl-0"
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-2.5 left-[calc(var(--thread-x)+0.5px)] -translate-x-1/2',
          isDiamond ? 'size-2.5 rotate-45 rounded-[1.5px]' : 'size-3 rounded-full',
          nodeFilled
            ? 'border-primary bg-primary border-2'
            : 'border-primary bg-background border-2'
        )}
      />

      {dateLabel ? (
        <time
          dateTime={dateTime}
          className="font-handwritten text-foreground mb-1.5 block text-2xl leading-tight lg:mb-0"
        >
          {dateLabel}
          {dateSublabel ? (
            <span className="text-muted-foreground ml-1.5 font-sans text-xs font-medium lg:mt-0.5 lg:ml-0 lg:block">
              {dateSublabel}
            </span>
          ) : null}
        </time>
      ) : (
        <div aria-hidden="true" className="hidden lg:block" />
      )}

      <div className="min-w-0">{children}</div>
    </article>
  );
}
