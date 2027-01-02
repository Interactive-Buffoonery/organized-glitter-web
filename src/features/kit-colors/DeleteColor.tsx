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
import { shapeName } from './chart';
import type { KitColorsResponse } from '@/types/pocketbase.types';

export function DeleteColor({
  row,
  title,
  pending,
  failed,
  changed,
  back,
  onDelete,
  reset,
}: {
  row: KitColorsResponse;
  title: string;
  pending: boolean;
  failed: boolean;
  changed: boolean;
  back: () => void;
  onDelete: () => void;
  reset: () => void;
}) {
  const details = [shapeName(row.drill_type), row.symbol && 'symbol ' + row.symbol]
    .filter(Boolean)
    .join(', ');
  return (
    <AlertDialog
      onOpenChange={open => {
        if (open) reset();
        else if (changed) back();
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="outline" type="button" className="text-destructive-text min-h-11 w-full">
          Delete color
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        className="ph-mask max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md gap-3 overflow-y-auto overscroll-contain rounded-xl p-5 wrap-anywhere"
        onEscapeKeyDown={event => {
          if (pending) event.preventDefault();
        }}
      >
        {changed ? (
          <>
            <AlertDialogTitle>Chart updated</AlertDialogTitle>
            <AlertDialogDescription role="alert">
              This color changed. Check the chart before deleting it.
            </AlertDialogDescription>
          </>
        ) : (
          <>
            <AlertDialogTitle>
              Delete {row.catalog} {row.code}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-foreground">
              This removes {row.name || row.catalog + ' ' + row.code}
              {details && ' (' + details + ')'} from the color chart for {title}.
            </AlertDialogDescription>
          </>
        )}
        {failed && (
          <p role="alert" className="text-destructive-text text-sm">
            Couldn’t delete this color. Try again.
          </p>
        )}
        {changed ? (
          <Button type="button" className="min-h-11" onClick={back}>
            Back to chart
          </Button>
        ) : (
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
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
