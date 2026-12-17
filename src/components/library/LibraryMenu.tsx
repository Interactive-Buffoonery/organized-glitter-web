import { useContext, useRef, useState, type ReactNode } from 'react';
import { Ellipsis } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useHomeSwipe } from '@/features/overview/useHomeSwipe';
import { cn } from '@/lib/utils';
import { LibraryContext } from './libraryContext';
import type { LibraryItem } from './shortcuts';
import { ActionChoices } from './LibraryActionChoices';

export function LibraryMenu({
  item,
  children,
  grid,
}: {
  item: LibraryItem;
  children?: ReactNode;
  grid?: boolean;
}) {
  const actions = useContext(LibraryContext);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const hold = useHomeSwipe(
    !!grid,
    false,
    false,
    () => {},
    () => setOpen(true),
    'grid'
  );
  const { onClick, ...handlers } = hold.handlers;
  if (!actions) return children;
  const label = 'More actions for ' + item.data.title;
  const menu = (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          ref={trigger}
          aria-label={label}
          onClick={event => event.stopPropagation()}
          className={cn(
            'text-link hover:bg-secondary focus-visible:ring-ring data-[state=open]:bg-secondary flex size-11 items-center justify-center rounded-full focus-visible:ring-2',
            children && 'absolute',
            grid ? 'top-0 right-0' : children ? 'top-1/2 right-1 -translate-y-1/2' : 'ml-auto'
          )}
        >
          <Ellipsis
            aria-hidden
            className={grid ? 'bg-card size-7 rounded-full p-1 shadow-sm' : 'size-5'}
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        aria-label={label}
        collisionPadding={8}
        className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-52 overflow-y-auto"
        onClick={event => event.stopPropagation()}
        onCloseAutoFocus={event => {
          if (
            !trigger.current?.contains(document.activeElement) &&
            document.activeElement?.closest('[role="dialog"]')
          )
            event.preventDefault();
        }}
      >
        <ActionChoices item={item} trigger={trigger} close={() => setOpen(false)} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
  if (!children) return menu;
  return (
    <div
      className={cn('relative min-w-0', grid && 'library-hold flex')}
      ref={grid ? hold.track : undefined}
      {...(grid && handlers)}
      onPointerDown={event => {
        if (
          grid &&
          event.currentTarget.contains(event.target as Node) &&
          !trigger.current?.contains(event.target as Node)
        )
          handlers.onPointerDown(event);
      }}
      onClickCapture={event => {
        if (
          !grid ||
          !event.currentTarget.contains(event.target as Node) ||
          trigger.current?.contains(event.target as Node)
        )
          return;
        onClick(event);
        if (event.defaultPrevented) event.stopPropagation();
      }}
      onKeyDownCapture={event => {
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
          event.preventDefault();
          setOpen(true);
        }
      }}
    >
      {children}
      {menu}
    </div>
  );
}
