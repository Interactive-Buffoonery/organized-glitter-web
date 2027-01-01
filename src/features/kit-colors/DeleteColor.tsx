import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { KitColorsResponse } from '@/types/pocketbase.types';

export function DeleteColor({
  row,
  title,
  pending,
  failed,
  onDelete,
  reset,
}: {
  row: KitColorsResponse;
  title: string;
  pending: boolean;
  failed: boolean;
  onDelete: () => void;
  reset: () => void;
}) {
  return (
    <AlertDialog
      onOpenChange={open => {
        if (open) reset();
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="outline" type="button" className="text-destructive-text min-h-11 w-full">
          Delete color
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        className="ph-mask w-[calc(100%-2rem)] max-w-md gap-3 rounded-xl p-5 wrap-anywhere"
        onEscapeKeyDown={event => {
          if (pending) event.preventDefault();
        }}
      >
        <AlertDialogTitle>
          Delete {row.catalog} {row.code}?
        </AlertDialogTitle>
        <AlertDialogDescription className="text-foreground">
          This removes {row.name || row.catalog + ' ' + row.code}
          {row.symbol && ' (symbol ' + row.symbol + ')'} from the color chart for {title}.
        </AlertDialogDescription>
        {failed && (
          <p role="alert" className="text-destructive-text text-sm">
            Couldn’t delete this color. Try again.
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel type="button" disabled={pending} className="min-h-11">
            Cancel
          </AlertDialogCancel>
          <Button
            variant="destructive"
            type="button"
            disabled={pending}
            onClick={onDelete}
            className="min-h-11"
          >
            Delete color
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
