import type { RefObject } from 'react';
import { ArrowDown, ArrowUp, Camera, Check, Ellipsis, Pause, PencilLine, Pin } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { useHomeActions } from '@/features/overview/useHomeActions';
import type { OverviewFeedItem } from '@/services/pocketbase/overview.service';

export type LogMode = 'log' | 'photo';

export function renderHomeRowActions({
  actions,
  item,
  order,
  openLog,
  revealed,
  inlineMore,
  inlineOpen,
  setInlineOpen,
  keepSwipeMenu,
  setKeepSwipeMenu,
}: {
  item: OverviewFeedItem;
  order?: string[];
  actions: ReturnType<typeof useHomeActions>;
  revealed: boolean;
  keepSwipeMenu: boolean;
  setKeepSwipeMenu: (keep: boolean) => void;
  inlineOpen: boolean;
  setInlineOpen: (open: boolean) => void;
  inlineMore: RefObject<HTMLButtonElement | null>;
  openLog: (mode: LogMode) => void;
}) {
  const { keys, toggle, canSave, reorder, busy, change, setReveal } = actions;
  const pinned = keys.includes(item.key);
  function setStatus(complete: boolean) {
    setReveal(null);
    change(item, complete);
  }
  if (order) {
    const index = order.indexOf(item.key);
    return {
      inline: (
        <>
          {[-1, 1].map(delta => {
            const unavailable = !canSave || !order[index + delta];
            const Icon = delta < 0 ? ArrowUp : ArrowDown;
            return (
              <button
                key={delta}
                type="button"
                className="text-link flex size-11 shrink-0 items-center justify-center aria-disabled:opacity-30"
                aria-disabled={unavailable}
                aria-label={'Move ' + item.title + (delta < 0 ? ' up' : ' down')}
                onClick={() => {
                  if (unavailable) return;
                  const next = [...order];
                  next.splice(index, 1);
                  next.splice(index + delta, 0, item.key);
                  reorder(next);
                }}
              >
                <Icon aria-hidden className="size-5" />
              </button>
            );
          })}
        </>
      ),
    };
  }
  const action =
    'flex min-h-16 w-[var(--action-width)] flex-col items-center justify-center gap-1 rounded-xl text-xs font-bold text-white [&_svg]:size-5';
  const swipeMore = (
    <button
      type="button"
      aria-label={'More actions for ' + item.title}
      className={action + ' bg-purple-800'}
    >
      <Ellipsis aria-hidden className="size-5" />
      More
    </button>
  );
  const inlineButton = (
    <button
      type="button"
      id={`home-more-${item.key}`}
      ref={inlineMore}
      aria-label={'More actions for ' + item.title}
      className="text-muted-foreground hover:bg-secondary focus-visible:ring-ring/50 flex size-11 items-center justify-center rounded-full focus-visible:ring-[3px] focus-visible:outline-none focus-visible:ring-inset"
    >
      <Ellipsis aria-hidden className="size-5" />
    </button>
  );
  const menu = (fromSwipe: boolean) => (
    <DropdownMenu
      open={fromSwipe ? undefined : inlineOpen}
      onOpenChange={open => {
        if (!fromSwipe) setInlineOpen(open);
        // Keep the closing menu anchored to its original trigger through the exit animation.
        if (open && fromSwipe) setKeepSwipeMenu(true);
        if (!open) setReveal(null);
      }}
    >
      <DropdownMenuTrigger asChild>{fromSwipe ? swipeMore : inlineButton}</DropdownMenuTrigger>
      <DropdownMenuContent
        onCloseAutoFocus={event => {
          if (!fromSwipe) return;
          setKeepSwipeMenu(false);
          event.preventDefault();
          if (
            document.activeElement !== document.body &&
            !(event.target instanceof HTMLElement && event.target.contains(document.activeElement))
          )
            return;
          inlineMore.current?.focus({ preventScroll: true });
        }}
        align="end"
        className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-56 max-w-[calc(100vw-1rem)] scroll-pt-20 overflow-y-auto overscroll-contain [&_[role=menuitem]]:min-h-11 [&_[role=menuitem]]:gap-2 [&_svg]:size-4"
      >
        <DropdownMenuLabel className="bg-popover sticky -top-1 z-10 wrap-anywhere">
          <span className="line-clamp-2">{item.title}</span>
          {item.kind === 'coloring-page' && (
            <span className="text-muted-foreground block truncate text-xs">{item.subtitle}</span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={!canSave} onSelect={() => toggle(item.key)}>
          <Pin aria-hidden fill={pinned ? 'currentColor' : 'none'} />
          {pinned ? 'Unpin' : 'Pin to top'}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => openLog('log')}>
          <PencilLine />
          Log progress
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => openLog('photo')}>
          <Camera />
          Add photo
        </DropdownMenuItem>
        <DropdownMenuItem disabled={busy} onSelect={() => setStatus(false)}>
          <Pause />
          Pause
        </DropdownMenuItem>
        <DropdownMenuItem disabled={busy} onSelect={() => setStatus(true)}>
          <Check />
          Mark complete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  return {
    shortcuts: (
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          aria-label={'Log progress for ' + item.title}
          className={action + ' bg-purple-800'}
          onClick={() => openLog('log')}
        >
          <PencilLine aria-hidden />
          Log
        </button>
        <button
          type="button"
          aria-label={'Photo for ' + item.title}
          className={action + ' bg-indigo-700'}
          onClick={() => openLog('photo')}
        >
          <Camera aria-hidden />
          Photo
        </button>
        {revealed || keepSwipeMenu ? menu(true) : swipeMore}
      </div>
    ),
    inline: <div className="flex shrink-0">{revealed ? inlineButton : menu(false)}</div>,
  };
}
