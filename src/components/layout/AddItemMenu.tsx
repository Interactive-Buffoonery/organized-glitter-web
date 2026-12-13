import { lazy, useRef, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ProtectedLazyRoute } from '@/components/routing/ProtectedLazyRoute';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { UseEnabledVerticalsResult } from '@/hooks/useEnabledVerticals';

const NoteTargetPicker = lazy(() =>
  import('@/components/notes-feed/NoteTargetPicker').then(module => ({
    default: module.NoteTargetPicker,
  }))
);

interface AddItemMenuProps {
  placement: 'overview' | 'bottom-nav';
  verticals: UseEnabledVerticalsResult;
  onNavigate?: (targetPath: string, linkName: string) => void;
}

export function AddItemMenu({ placement, verticals, onNavigate }: AddItemMenuProps) {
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

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild ref={addButton}>
          {bottomNav ? (
            <Button
              type="button"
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
              setPickerState('open');
            }}
          >
            Add a progress note
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {pickerState !== 'idle' && (
        <ProtectedLazyRoute suspense="bare" errorBoundary="Progress note picker">
          <NoteTargetPicker
            open={pickerState === 'open'}
            onOpenChange={open => setPickerState(open ? 'open' : 'closed')}
            onCloseAutoFocus={event => {
              event.preventDefault();
              addButton.current?.focus();
            }}
            verticals={{ diamond_painting, coloring_books }}
          />
        </ProtectedLazyRoute>
      )}
    </>
  );
}
