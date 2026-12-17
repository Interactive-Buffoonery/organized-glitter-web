import { useLayoutEffect, useRef, type ReactElement, type RefObject } from 'react';
import { ChevronLeft } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { suppressTouchRelease } from '@/features/overview/useHomeSwipe';
import { ActionChoices, StatusChoices } from './LibraryActionChoices';
import type { LibraryItem } from './shortcuts';

type Page = 'More' | 'Status' | null;

export function CompactLibraryMenu({
  item,
  page,
  setPage,
  source,
  children,
}: {
  item: LibraryItem;
  page: Page;
  setPage: (page: Page) => void;
  source: RefObject<HTMLElement | null>;
  children: ReactElement;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const touch = useRef(false);
  const previous = useRef<Page>(null);
  useLayoutEffect(() => {
    if (previous.current && page && previous.current !== page) {
      content.current?.scrollTo(0, 0);
      content.current
        ?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')
        ?.focus({ preventScroll: true });
    }
    previous.current = page;
  }, [page]);
  return (
    <DropdownMenu
      open={page !== null}
      onOpenChange={open => {
        if (open) source.current = anchor.current;
        setPage(open ? 'More' : null);
      }}
    >
      <DropdownMenuTrigger
        ref={anchor}
        asChild
        onPointerDown={event => {
          touch.current = event.pointerType === 'touch';
          if (touch.current) event.preventDefault();
        }}
        onPointerCancel={() => {
          touch.current = false;
        }}
        onClick={event => {
          if (!touch.current && event.detail !== 0) return;
          touch.current = false;
          source.current = anchor.current;
          setPage('More');
        }}
      >
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        ref={content}
        align="end"
        collisionPadding={{ top: 64, right: 8, bottom: 34, left: 8 }}
        onPointerDownOutside={event => {
          if (event.detail.originalEvent.pointerType === 'touch') suppressTouchRelease();
        }}
        updatePositionStrategy="always"
        aria-label={'More actions for ' + item.data.title}
        className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-56 scroll-pt-14 overflow-y-auto overscroll-contain data-[state=closed]:hidden [&_[role=menuitem]]:min-h-11"
        onCloseAutoFocus={event => {
          const active = document.activeElement;
          if (
            active &&
            active !== document.body &&
            !(event.target instanceof HTMLElement && event.target.contains(active))
          ) {
            event.preventDefault();
          } else if (source.current && source.current !== anchor.current) {
            event.preventDefault();
            source.current.focus({ preventScroll: true });
          }
        }}
      >
        <DropdownMenuLabel className="bg-popover sticky -top-1 z-10 line-clamp-2 wrap-anywhere">
          {item.data.title}
        </DropdownMenuLabel>
        {page === 'Status' ? (
          <>
            <DropdownMenuItem
              onSelect={event => {
                event.preventDefault();
                setPage('More');
              }}
            >
              <ChevronLeft aria-hidden className="size-4" /> Back
            </DropdownMenuItem>
            <StatusChoices item={item} trigger={source} />
          </>
        ) : (
          <ActionChoices item={item} trigger={source} showStatus={() => setPage('Status')} />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
