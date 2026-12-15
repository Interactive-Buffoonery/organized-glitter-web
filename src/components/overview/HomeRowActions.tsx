import type { RefObject } from 'react';
import { ArrowDown, ArrowUp, Camera, Check, Ellipsis, Pause, PencilLine, Pin } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
  managing,
  inlineMore,
  inlineOpen,
  setInlineOpen,
  keepManageMenu,
  setKeepManageMenu,
}: {
  item: OverviewFeedItem;
  order?: string[];
  actions: ReturnType<typeof useHomeActions>;
  managing: boolean;
  keepManageMenu: boolean;
  setKeepManageMenu: (keep: boolean) => void;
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
  const log = (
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
    </div>
  );
  const manageMore = (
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
      ref={inlineMore}
      aria-label={'More actions for ' + item.title}
      className="text-muted-foreground hover:bg-secondary flex size-11 items-center justify-center rounded-full"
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
        if (open && fromSwipe) setKeepManageMenu(true);
        if (!open) setReveal(null);
      }}
    >
      <DropdownMenuTrigger asChild>{fromSwipe ? manageMore : inlineButton}</DropdownMenuTrigger>
      <DropdownMenuContent
        onCloseAutoFocus={event => {
          if (!fromSwipe) return;
          setKeepManageMenu(false);
          event.preventDefault();
          if (
            document.activeElement !== document.body &&
            !(event.target instanceof HTMLElement && event.target.contains(document.activeElement))
          )
            return;
          inlineMore.current?.focus({ preventScroll: true });
        }}
        align={fromSwipe ? 'start' : 'end'}
        className="min-w-48 [&_[role=menuitem]]:min-h-11 [&_[role=menuitem]]:gap-2 [&_svg]:size-4"
      >
        <DropdownMenuItem disabled={!canSave} onSelect={() => toggle(item.key)}>
          <Pin aria-hidden fill={pinned ? 'currentColor' : 'none'} />
          {pinned ? 'Unpin from Home' : 'Pin to Home'}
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
    log,
    manage: (
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          aria-label={'Pause ' + item.title}
          className={action + ' bg-rose-800'}
          disabled={busy}
          onClick={() => setStatus(false)}
        >
          <Pause aria-hidden />
          Pause
        </button>
        <button
          type="button"
          aria-label={'Complete ' + item.title}
          className={action + ' bg-emerald-800'}
          disabled={busy}
          onClick={() => setStatus(true)}
        >
          <Check aria-hidden />
          Complete
        </button>
        {managing || keepManageMenu ? menu(true) : manageMore}
      </div>
    ),
    inline: <div className="flex shrink-0">{managing ? inlineButton : menu(false)}</div>,
  };
}
