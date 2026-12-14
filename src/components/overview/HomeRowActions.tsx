import { ArrowDown, ArrowUp, Camera, Check, Ellipsis, Pause, PencilLine, Pin } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useRowActions } from '@/features/overview/useHomeActions';
import type { OverviewFeedItem } from '@/services/pocketbase/overview.service';

export type LogMode = 'log' | 'photo';

export function HomeRowActions({
  item,
  order,
  openLog,
}: {
  item: OverviewFeedItem;
  order?: string[];
  openLog: (mode: LogMode) => void;
}) {
  const { keys, toggle, canSave, reorder, busy, change, reveal, setReveal } = useRowActions();
  const pinned = keys.includes(item.key);
  const side = reveal?.key === item.key ? reveal.side : null;
  function setStatus(complete: boolean) {
    setReveal(null);
    change(item, complete);
  }
  if (order) {
    const index = order.indexOf(item.key);
    return (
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
    );
  }
  const action =
    'flex min-h-16 w-[clamp(3.4rem,16vw,4.5rem)] flex-col items-center justify-center gap-1 rounded-xl text-xs font-bold text-white motion-safe:animate-in motion-safe:fade-in [&_svg]:size-5';
  if (side === 'log')
    return (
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
  const managing = side === 'manage';
  return (
    <div className={managing ? 'order-first flex shrink-0 gap-1' : 'flex shrink-0'}>
      {managing && (
        <>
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
        </>
      )}
      <DropdownMenu
        onOpenChange={open => {
          if (!open) setReveal(null);
        }}
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={'More actions for ' + item.title}
            className={
              managing
                ? action + ' bg-purple-800'
                : 'text-muted-foreground hover:bg-secondary flex size-11 items-center justify-center rounded-full'
            }
          >
            <Ellipsis aria-hidden className="size-5" />
            {managing && 'More'}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align={managing ? 'start' : 'end'}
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
    </div>
  );
}
