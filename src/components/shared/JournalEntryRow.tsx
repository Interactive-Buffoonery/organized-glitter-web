import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type JournalNodeShape = 'circle' | 'diamond';
export type JournalNodeTone = 'default' | 'subtle';
export type JournalEntrySpacing = 'default' | 'tight' | 'stub';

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
  hideDate?: boolean;
  nodeShape?: JournalNodeShape;
  nodeFilled?: boolean;
  nodeTone?: JournalNodeTone;
  spacing?: JournalEntrySpacing;
  header?: ReactNode;
  children: ReactNode;
  className?: string;
}

const SPACING_CLASS: Record<JournalEntrySpacing, string> = {
  default: 'pb-7 lg:pb-9 last:pb-0',
  tight: 'pb-4 lg:pb-5 last:pb-0',
  stub: 'pb-3.5 lg:pb-4 last:pb-0',
};

export function JournalEntryRow({
  dateTime,
  dateLabel,
  dateSublabel,
  hideDate = false,
  nodeShape = 'circle',
  nodeFilled = false,
  nodeTone = 'default',
  spacing = 'default',
  header,
  children,
  className,
}: JournalEntryRowProps) {
  const isSubtle = nodeTone === 'subtle';
  const isDiamond = nodeShape === 'diamond';

  return (
    <article
      data-node-shape={nodeShape}
      data-node-filled={String(nodeFilled)}
      className={cn(
        'group/entry relative pl-7 lg:grid lg:grid-cols-[96px_minmax(0,1fr)] lg:items-start lg:gap-7 lg:pl-0',
        SPACING_CLASS[spacing],
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute left-[calc(var(--thread-x)+0.5px)] -translate-x-1/2',
          isSubtle ? 'top-2' : 'top-2.5',
          isDiamond
            ? cn('rotate-45', isSubtle ? 'size-2 rounded-[1px]' : 'size-2.5 rounded-[1.5px]')
            : cn('rounded-full', isSubtle ? 'size-2' : 'size-3'),
          isSubtle
            ? 'border-primary/50 bg-background border-[1.5px]'
            : nodeFilled
              ? 'border-primary bg-primary border-2'
              : 'border-primary bg-background border-2'
        )}
      />

      {hideDate ? (
        <div aria-hidden="true" className="hidden lg:block" />
      ) : dateLabel ? (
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

      <div className="min-w-0">
        {header ? <div className="mb-2">{header}</div> : null}
        {children}
      </div>
    </article>
  );
}
