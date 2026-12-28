import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Camera,
  Layers,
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
import { CompactLibraryMenu } from './CompactLibraryMenu';
import { LibraryMenu } from './LibraryMenu';
import { LibraryContext } from './libraryContext';
import { menuActions, swipeShortcuts, type Shortcut, type LibraryItem } from './shortcuts';
import '@/components/overview/homeSwipe.css';
import './libraryRow.css';

const icons = {
  Photo: Camera,
  Collection: Layers,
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

type Props = { grid?: boolean; item: LibraryItem; children: ReactNode };
export function LibraryRow(props: Props) {
  const actions = useContext(LibraryContext);
  if (!actions) return props.children;
  if (!actions.compact) return <LibraryMenu {...props} />;
  return <InteractiveRow {...props} actions={actions} />;
}
/** The row clips its link's own ring, so the wrapper shows it instead. */
function syncFocusRing({ currentTarget }: React.SyntheticEvent) {
  currentTarget
    .closest('.library-hold')
    ?.toggleAttribute('data-focus-ring', !!currentTarget.querySelector(':focus-visible'));
}
function InteractiveRow({
  grid,
  item,
  children,
  actions,
}: Props & { actions: NonNullable<React.ContextType<typeof LibraryContext>> }) {
  const { reveal, setReveal, select, busy } = actions;
  const key = item.kind + item.data.id + item.data.status;
  const open = reveal === key;
  const face = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<'More' | 'Status' | null>(null);
  const source = useRef<HTMLElement | null>(null);
  const run = (action: Shortcut) => {
    const trigger = face.current?.querySelector<HTMLElement>('a,button');
    if (!trigger) return;
    if (action === 'More' || action === 'Status') {
      source.current = trigger;
      setReveal(null);
      setMenu(action);
    } else select(item, action, trigger);
  };
  const swipe = useHomeSwipe(
    true,
    open,
    !!reveal,
    next => setReveal(next ? key : null),
    () => run('More'),
    grid ? 'grid' : 'row'
  );
  const { onClick, ...handlers } = swipe.handlers;
  useEffect(() => {
    if (!open) return;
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
  }, [open, reveal, setReveal]);
  const content = (
    <div
      ref={face}
      className={grid ? 'flex h-full' : 'touch-pan-y touch-pinch-zoom'}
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
  const popup = (
    <CompactLibraryMenu item={item} page={menu} setPage={setMenu} source={source}>
      <button
        type="button"
        aria-label={'More actions for ' + item.data.title}
        inert={open}
        className={cn(
          'text-link focus-visible:ring-ring absolute right-0 flex size-11 items-center justify-center rounded-full focus-visible:ring-2',
          grid ? 'top-0' : 'library-more top-1/2 -translate-y-1/2'
        )}
      >
        <Ellipsis
          aria-hidden
          className={
            grid
              ? 'bg-card size-7 rounded-full p-1 shadow-sm @max-[96px]:absolute @max-[96px]:top-1 @max-[96px]:right-1 @max-[96px]:size-5 @max-[96px]:p-0.5'
              : 'size-5'
          }
        />
      </button>
    </CompactLibraryMenu>
  );
  if (grid)
    return (
      <div className="library-hold @container relative min-w-0" ref={swipe.track}>
        {content}
        {popup}
      </div>
    );
  const shortcuts = swipeShortcuts(menuActions(item));
  return (
    <div className="library-hold ring-ring overflow-clip rounded-xl data-focus-ring:ring-2">
      <div
        ref={swipe.track}
        className={cn(
          'home-swipe-track relative',
          open && 'home-swipe-open',
          typeof CSSPropertyRule === 'undefined' && 'home-swipe-fallback'
        )}
        style={{ '--action-count': shortcuts.length } as React.CSSProperties}
      >
        <div
          ref={swipe.panel}
          inert={!open}
          aria-hidden={!open}
          className="home-swipe-trailing absolute inset-y-0 left-full flex gap-1 py-1 pl-1"
        >
          {shortcuts.map(action => {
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
        <div
          className="library-face"
          onFocus={syncFocusRing}
          onBlur={syncFocusRing}
          onKeyDown={syncFocusRing}
          onKeyUp={syncFocusRing}
        >
          {content}
        </div>
        {popup}
      </div>
    </div>
  );
}
