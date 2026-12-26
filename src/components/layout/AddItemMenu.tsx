import { betaFeature } from '@/lib/releaseFeatures';
import { Suspense, useRef, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import RouteErrorBoundary from '@/components/error/RouteErrorBoundary';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { PageLoading } from '@/components/ui/page-loading';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { UseEnabledVerticalsResult } from '@/hooks/useEnabledVerticals';
import { lazyPanel } from '@/utils/perf/lazyPanel';

const NoteTargetPicker = lazyPanel('NoteTargetPicker', () =>
  import('@/components/notes-feed/NoteTargetPicker').then(module => ({
    default: module.NoteTargetPicker,
  }))
);

interface AddItemMenuProps {
  placement: 'overview' | 'bottom-nav' | 'header';
  verticals: UseEnabledVerticalsResult;
  showTrigger?: boolean;
  onNavigate?: (targetPath: string, linkName: string) => void;
}

export function AddItemMenu({
  placement,
  verticals,
  showTrigger = true,
  onNavigate,
}: AddItemMenuProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const addButton = useRef<HTMLButtonElement>(null);
  const [pickerState, setPickerState] = useState<'idle' | 'open' | 'closed'>('idle');
  const bottomNav = placement === 'bottom-nav';
  const { diamond_painting, coloring_books, isLoading } = verticals;

  if (isLoading || (!diamond_painting && !coloring_books)) return null;

  const navigateTo = (path: string, label: string) => {
    onNavigate?.(path, label);
    navigate(path);
  };

  const pickerOpen = pickerState === 'open';
  const setPickerOpen = (open: boolean) => setPickerState(open ? 'open' : 'closed');
  const restoreFocus = (event: Event) => {
    event.preventDefault();
    const trigger =
      addButton.current ?? document.querySelector<HTMLButtonElement>('[data-bottom-nav-add]');
    trigger?.focus();
  };

  const pickerFallback = (failed: boolean) => (
    <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto"
        onCloseAutoFocus={pickerOpen ? undefined : restoreFocus}
      >
        <DialogTitle className={failed ? 'pr-8' : 'sr-only'}>
          {failed ? 'Could not open progress notes' : 'Add a progress note'}
        </DialogTitle>
        {failed ? (
          <Button type="button" onClick={() => window.location.reload()}>
            Reload page
          </Button>
        ) : (
          <PageLoading />
        )}
      </DialogContent>
    </Dialog>
  );

  return (
    <>
      {showTrigger && (
        <DropdownMenu onOpenChange={open => open && NoteTargetPicker.preload()}>
          <DropdownMenuTrigger asChild ref={addButton}>
            {placement === 'header' ? (
              <Button
                type="button"
                size="icon-touch"
                className="rounded-full [&_svg]:size-6"
                aria-label="Add new item"
              >
                <Plus aria-hidden />
              </Button>
            ) : bottomNav ? (
              <Button
                type="button"
                data-bottom-nav-add=""
                variant="ghost"
                className="bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary h-auto min-h-[44px] min-w-[44px] flex-col gap-0 rounded-full px-3 py-2 [&_svg]:size-6"
                aria-label="Add new item"
              >
                <Plus className="mb-1" />
                <span className="text-xs leading-none font-medium">Add</span>
              </Button>
            ) : (
              <Button
                type="button"
                size="touch"
                className="ml-auto hidden shrink-0 lg:inline-flex"
                aria-label="Add new item"
              >
                <Plus aria-hidden="true" /> Add <ChevronDown aria-hidden="true" />
              </Button>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side={bottomNav ? 'top' : 'bottom'}
            align={bottomNav ? 'center' : 'end'}
            sideOffset={bottomNav ? 10 : 8}
            className={bottomNav ? 'mb-1 w-56 rounded-lg p-1' : 'w-64 rounded-lg p-1'}
          >
            {diamond_painting && (
              <DropdownMenuItem
                className="min-h-12 text-base"
                onSelect={() => navigateTo('/projects/new', 'Add -> New diamond painting')}
              >
                New diamond painting
              </DropdownMenuItem>
            )}
            {coloring_books && (
              <DropdownMenuItem
                className="min-h-12 text-base"
                onSelect={() =>
                  navigateTo('/projects/new?craft=coloring', 'Add -> New coloring book')
                }
              >
                New coloring book
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="min-h-12 text-base"
              onSelect={() => {
                onNavigate?.(location.pathname, 'Add -> Add a progress note');
                NoteTargetPicker.open(() => setPickerOpen(true));
              }}
            >
              Add a progress note
            </DropdownMenuItem>
            {!!import.meta.env.OG_BETA_FEATURES &&
              diamond_painting &&
              betaFeature('og-gemsflow-import') && (
                <DropdownMenuItem
                  className="min-h-12 text-base"
                  onSelect={() => navigateTo('/profile?tab=data', 'Add -> Import kits')}
                >
                  Import kits
                </DropdownMenuItem>
              )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {pickerState !== 'idle' && (
        <RouteErrorBoundary routeName="Progress note picker" fallback={pickerFallback(true)}>
          <Suspense fallback={pickerFallback(false)}>
            <NoteTargetPicker
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              onCloseAutoFocus={restoreFocus}
              verticals={{ diamond_painting, coloring_books }}
            />
          </Suspense>
        </RouteErrorBoundary>
      )}
    </>
  );
}
