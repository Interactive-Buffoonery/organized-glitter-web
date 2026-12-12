import { useRef } from 'react';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type RowAction = (trigger: HTMLButtonElement) => void;

interface CompactRowActionsProps {
  name: string;
  onEdit: RowAction;
  onDelete: RowAction;
  editDisabled?: boolean;
  deleteDisabled?: boolean;
}

export function CompactRowActions({
  name,
  onEdit,
  onDelete,
  editDisabled,
  deleteDisabled,
}: CompactRowActionsProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const selectedAction = useRef<RowAction | null>(null);

  return (
    <div className="sm:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger asChild ref={trigger}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Actions for ${name}`}
            className="text-primary size-11"
          >
            <MoreHorizontal aria-hidden="true" className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onCloseAutoFocus={event => {
            const action = selectedAction.current;
            selectedAction.current = null;
            if (!action || !trigger.current) return;
            event.preventDefault();
            action(trigger.current);
          }}
        >
          <DropdownMenuItem
            className="min-h-11 gap-2"
            disabled={editDisabled}
            onSelect={() => {
              selectedAction.current = onEdit;
            }}
          >
            <Pencil aria-hidden="true" className="size-4" />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive-text focus:text-destructive-text min-h-11 gap-2"
            disabled={deleteDisabled}
            onSelect={() => {
              selectedAction.current = onDelete;
            }}
          >
            <Trash2 aria-hidden="true" className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
