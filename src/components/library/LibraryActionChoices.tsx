import { useContext, useEffect, type RefObject, type ReactNode } from 'react';
import {
  Camera,
  Layers,
  Check,
  ChevronRight,
  PencilLine,
  Pin,
  PinOff,
  SquarePen,
  Tags,
  BookOpen,
} from 'lucide-react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { PROJECT_STATUS_OPTIONS } from '@/components/projects/projectStatusPresentation';
import { ColoringBooksStatusOptions } from '@/types/pocketbase.types';
import { COLORING_BOOK_STATUS_LABEL, PROJECT_FILTER_STATUS_LABEL } from '@/utils/statusColors';
import { useHomePins } from '@/features/overview/useHomeActions';
import { collectionsEnabled } from '@/features/collections/flags';
import { LibraryContext } from './libraryContext';
import type { LibraryItem } from './shortcuts';

type Props = { item: LibraryItem; trigger: RefObject<HTMLElement | null> };
function Choice({
  children,
  disabled,
  choose,
  keepOpen,
}: {
  children: ReactNode;
  disabled?: boolean;
  choose: () => void;
  keepOpen?: boolean;
}) {
  const style = 'min-h-9 gap-2 [&_svg]:size-4';
  return (
    <DropdownMenuItem
      className={style}
      disabled={disabled}
      onSelect={event => {
        if (keepOpen) event.preventDefault();
        choose();
      }}
    >
      {children}
    </DropdownMenuItem>
  );
}
export function StatusChoices({ item, trigger }: Props) {
  const actions = useContext(LibraryContext)!;
  function option(value: string, label: string, choose: () => void) {
    const current = item.data.status === value;
    return (
      <Choice key={value} disabled={actions.busy || current} choose={choose}>
        {label}
        {current && <Check aria-label="Current status" />}
      </Choice>
    );
  }
  return item.kind === 'kit'
    ? PROJECT_STATUS_OPTIONS.map(({ value }) =>
        option(value, PROJECT_FILTER_STATUS_LABEL[value], () => {
          if (trigger.current) actions.changeKit(item.data, value, trigger.current);
        })
      )
    : Object.values(ColoringBooksStatusOptions).map(value =>
        option(value, COLORING_BOOK_STATUS_LABEL[value], () => {
          if (trigger.current) actions.changeBook(item.data, value, trigger.current);
        })
      );
}
export function ActionChoices({ item, trigger, showStatus }: Props & { showStatus?: () => void }) {
  const actions = useContext(LibraryContext)!;
  const { preloadEditor } = actions;
  // The choices only mount while a menu is open.
  useEffect(() => preloadEditor(item.kind), [preloadEditor, item.kind]);
  function select(action: 'Edit' | 'Photo' | 'Log' | 'Pages' | 'Collection') {
    if (trigger.current) actions.select(item, action, trigger.current);
  }
  const status = (
    <>
      <Tags aria-hidden />
      Change status
      <ChevronRight className="ml-auto" aria-hidden />
    </>
  );
  return (
    <>
      {showStatus ? (
        <Choice keepOpen choose={showStatus} disabled={actions.busy}>
          {status}
        </Choice>
      ) : (
        <Menu.Sub>
          <Menu.SubTrigger className="focus:bg-secondary data-[state=open]:bg-secondary flex min-h-9 items-center gap-2 rounded-sm px-2 text-sm outline-none [&_svg]:size-4">
            {status}
          </Menu.SubTrigger>
          <Menu.Portal>
            <Menu.SubContent
              className="bg-popover text-popover-foreground z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-40 overflow-y-auto rounded-md border p-1 shadow-md"
              sideOffset={4}
              collisionPadding={8}
            >
              <Menu.Label className="max-w-52 truncate px-2 py-1 text-sm font-semibold">
                {item.data.title}
              </Menu.Label>
              <StatusChoices item={item} trigger={trigger} />
            </Menu.SubContent>
          </Menu.Portal>
        </Menu.Sub>
      )}
      <Choice choose={() => select('Edit')} disabled={actions.busy}>
        <SquarePen aria-hidden />
        {item.kind === 'kit' ? 'Edit project' : 'Edit book'}
      </Choice>
      <DropdownMenuSeparator />
      {collectionsEnabled() && (
        <Choice choose={() => select('Collection')} disabled={actions.busy}>
          <Layers aria-hidden />
          {item.kind === 'kit' ? 'Add to collection' : 'Add pages to collection'}
        </Choice>
      )}
      {item.kind === 'book' ? (
        <Choice choose={() => select('Pages')}>
          <BookOpen aria-hidden />
          View pages
        </Choice>
      ) : (
        <>
          <Choice choose={() => select('Log')}>
            <PencilLine aria-hidden />
            Log progress
          </Choice>
          <Choice choose={() => select('Photo')}>
            <Camera aria-hidden />
            Add photo
          </Choice>
          {item.data.status === 'progress' && (
            <PinAction userId={actions.userId} id={item.data.id} />
          )}
        </>
      )}
    </>
  );
}
function PinAction({ userId, id }: { userId: string; id: string }) {
  const pins = useHomePins(userId);
  const key = 'diamond-project-' + id;
  const pinned = pins.keys.includes(key);
  const Icon = pinned ? PinOff : Pin;
  if (pins.failed)
    return (
      <Choice keepOpen choose={() => void pins.retry()}>
        Retry loading pins
      </Choice>
    );
  return (
    <Choice disabled={!pins.canSave} choose={() => pins.toggle(key)}>
      <Icon aria-hidden />
      {pinned ? 'Unpin from Home' : 'Pin to Home'}
    </Choice>
  );
}
