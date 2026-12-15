import { useContext, useEffect, useRef, type ReactNode } from 'react';
import {
  Camera,
  Check,
  Ellipsis,
  Pause,
  PencilLine,
  Play,
  BookOpen,
  PackageCheck,
  ShoppingBag,
  Boxes,
  Tags,
  SquarePen,
} from 'lucide-react';
import { useHomeSwipe } from '@/features/overview/useHomeSwipe';
import { cn } from '@/lib/utils';
import { LibraryContext } from './libraryContext';
import { panels, type Shortcut, type LibraryItem } from './shortcuts';
import '@/components/overview/homeSwipe.css';
import './libraryRow.css';

const icons = {
  Photo: Camera,
  Log: PencilLine,
  Pause,
  Complete: Check,
  More: Ellipsis,
  Resume: Play,
  Start: Play,
  Pages: BookOpen,
  Edit: SquarePen,
  Received: PackageCheck,
  Purchased: ShoppingBag,
  'Kit up': Boxes,
  Status: Tags,
};
const colors: Partial<Record<Shortcut, string>> = {
  Pause: 'bg-rose-800',
  Complete: 'bg-emerald-800',
  Photo: 'bg-indigo-700',
  Start: 'bg-emerald-800',
  Resume: 'bg-emerald-800',
  Received: 'bg-teal-800',
  Purchased: 'bg-sky-800',
  'Kit up': 'bg-teal-800',
  Edit: 'bg-indigo-700',
};

type Props = { item: LibraryItem; children: ReactNode };
export function LibraryRow(props: Props) {
  const actions = useContext(LibraryContext);
  return actions ? <InteractiveRow {...props} actions={actions} /> : props.children;
}
function InteractiveRow({
  item,
  children,
  actions,
}: Props & { actions: NonNullable<React.ContextType<typeof LibraryContext>> }) {
  const { grid, reveal, setReveal, select, busy } = actions;
  const key = item.kind + item.data.id + item.data.status;
  const side = reveal?.key === key ? reveal.side : null;
  const face = useRef<HTMLDivElement>(null);
  const run = (action: Shortcut) => {
    const trigger = face.current?.querySelector<HTMLElement>('a,button');
    if (trigger) select(item, action, trigger);
  };
  const swipe = useHomeSwipe(
    true,
    side,
    !!reveal,
    next => setReveal(next ? { key, side: next } : null),
    () => run('More'),
    grid ? 'grid' : 'row'
  );
  const { onClick, ...handlers } = swipe.handlers;
  useEffect(() => {
    if (!side) return;
    const row = face.current?.closest('.home-swipe-track');
    const dismiss = () => {
      if (row?.contains(document.activeElement))
        face.current?.querySelector<HTMLElement>('a,button')?.focus({ preventScroll: true });
      setReveal(current => (current === reveal ? null : current));
    };
    const outside = (event: Event) => {
      if (!row?.contains(event.target as Node)) dismiss();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    window.addEventListener('scroll', dismiss, { passive: true });
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('scroll', dismiss);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape);
      setReveal(current => (current === reveal ? null : current));
    };
  }, [side, reveal, setReveal]);
  const content = (
    <div
      ref={face}
      className={grid ? 'h-full' : 'touch-pan-y touch-pinch-zoom'}
      {...handlers}
      onClickCapture={event => {
        onClick(event);
        if (event.defaultPrevented) event.stopPropagation();
      }}
      onDragStart={event => event.preventDefault()}
      onKeyDownCapture={event => {
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
          event.preventDefault();
          run('More');
        }
      }}
    >
      {children}
    </div>
  );
  if (grid)
    return (
      <div className="library-hold group/hold relative min-w-0" ref={swipe.track}>
        {content}
        <button
          type="button"
          className="bg-card text-link pointer-events-none absolute top-1 right-1 flex size-11 items-center justify-center rounded-full opacity-0 shadow-sm group-focus-within/hold:pointer-events-auto group-focus-within/hold:opacity-100"
          aria-label={'More actions for ' + item.data.title}
          onClick={() => run('More')}
        >
          <Ellipsis aria-hidden className="size-5" />
        </button>
      </div>
    );
  const shortcuts = panels(item);
  function panel(name: 'manage' | 'log') {
    return (
      <div
        ref={swipe[name]}
        inert={side !== name}
        aria-hidden={side !== name}
        className={cn(
          'absolute inset-y-0 flex gap-1 py-1',
          name === 'manage'
            ? 'home-swipe-leading right-full pr-1'
            : 'home-swipe-trailing left-full pl-1'
        )}
      >
        {shortcuts[name].map(action => {
          const Icon = icons[action];
          return (
            <button
              type="button"
              key={action}
              disabled={busy}
              onClick={() => run(action)}
              className={cn(
                'flex w-[var(--action-width)] flex-col items-center justify-center gap-1 rounded-xl text-xs font-bold text-white max-[420px]:text-[11px]',
                colors[action] ?? 'bg-purple-800'
              )}
            >
              <Icon aria-hidden className="size-5" />
              {action}
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className="library-hold overflow-clip rounded-xl">
      <div
        ref={swipe.track}
        className={cn(
          'home-swipe-track relative',
          side === 'manage' && 'home-swipe-manage',
          side === 'log' && 'home-swipe-log',
          typeof CSSPropertyRule === 'undefined' && 'home-swipe-fallback'
        )}
        style={
          {
            '--manage-count': shortcuts.manage.length,
            '--log-count': shortcuts.log.length,
          } as React.CSSProperties
        }
      >
        {panel('manage')}
        {panel('log')}
        <div className="library-face">{content}</div>
        <button
          type="button"
          aria-label={'More actions for ' + item.data.title}
          inert={!!side}
          onClick={() => run('More')}
          className="library-more text-link absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-full"
        >
          <Ellipsis aria-hidden className="size-5" />
        </button>
      </div>
    </div>
  );
}
