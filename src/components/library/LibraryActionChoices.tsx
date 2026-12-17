import { useContext, type RefObject, type ReactNode } from 'react';
import {
  Camera,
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
import { Button } from '@/components/ui/button';
import { PROJECT_STATUS_OPTIONS } from '@/components/projects/projectStatusPresentation';
import { ColoringBooksStatusOptions } from '@/types/pocketbase.types';
import { COLORING_BOOK_STATUS_LABEL, PROJECT_FILTER_STATUS_LABEL } from '@/utils/statusColors';
import { useHomePins } from '@/features/overview/useHomeActions';
import { LibraryContext } from './libraryContext';
import type { LibraryItem } from './shortcuts';

type Props = { item: LibraryItem; trigger: RefObject<HTMLElement | null>; mobile?: boolean };
function Choice({
  mobile,
  children,
  disabled,
  choose,
  keepOpen,
}: {
  mobile?: boolean;
  children: ReactNode;
  disabled?: boolean;
  choose: () => void;
  keepOpen?: boolean;
}) {
  const style = 'min-h-9 gap-2 [&_svg]:size-4';
  return mobile ? (
    <Button
      type="button"
      className={style + ' min-h-11 justify-start'}
      variant="ghost"
      disabled={disabled}
      onClick={choose}
    >
      {children}
    </Button>
  ) : (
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
export function StatusChoices({ item, trigger, mobile }: Props) {
  const actions = useContext(LibraryContext)!;
  function option(value: string, label: string, choose: () => void) {
    const current = item.data.status === value;
    return (
      <Choice key={value} mobile={mobile} disabled={actions.busy || current} choose={choose}>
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
export function ActionChoices({ item, trigger, mobile, close }: Props & { close: () => void }) {
  const actions = useContext(LibraryContext)!;
  function select(action: 'Status' | 'Edit' | 'Photo' | 'Log' | 'Pages') {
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
      {mobile ? (
        <Choice mobile choose={() => select('Status')} disabled={actions.busy}>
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
              <StatusChoices item={item} trigger={trigger} />
            </Menu.SubContent>
          </Menu.Portal>
        </Menu.Sub>
      )}
      <Choice mobile={mobile} choose={() => select('Edit')} disabled={actions.busy}>
        <SquarePen aria-hidden />
        {item.kind === 'kit' ? 'Edit project' : 'Edit book'}
      </Choice>
      {!mobile && <DropdownMenuSeparator />}
      {item.kind === 'book' ? (
        <Choice mobile={mobile} choose={() => select('Pages')}>
          <BookOpen aria-hidden />
          View pages
        </Choice>
      ) : (
        <>
          <Choice mobile={mobile} choose={() => select('Log')}>
            <PencilLine aria-hidden />
            Log progress
          </Choice>
          <Choice mobile={mobile} choose={() => select('Photo')}>
            <Camera aria-hidden />
            Add photo
          </Choice>
          {item.data.status === 'progress' && (
            <PinAction userId={actions.userId} id={item.data.id} mobile={mobile} close={close} />
          )}
        </>
      )}
    </>
  );
}
function PinAction({
  userId,
  id,
  mobile,
  close,
}: {
  userId: string;
  id: string;
  mobile?: boolean;
  close: () => void;
}) {
  const pins = useHomePins(userId);
  const key = 'diamond-project-' + id;
  const pinned = pins.keys.includes(key);
  const Icon = pinned ? PinOff : Pin;
  if (pins.failed)
    return (
      <Choice mobile={mobile} keepOpen choose={() => void pins.retry()}>
        Retry loading pins
      </Choice>
    );
  return (
    <Choice
      mobile={mobile}
      disabled={!pins.canSave}
      choose={() => {
        pins.toggle(key);
        close();
      }}
    >
      <Icon aria-hidden />
      {pinned ? 'Unpin from Home' : 'Pin to Home'}
    </Choice>
  );
}
