import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

interface RemoveCoverDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRemove: (keepInAlbum: boolean) => void;
}

export function RemoveCoverDialog({ open, onOpenChange, onRemove }: RemoveCoverDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove cover photo?</AlertDialogTitle>
          <AlertDialogDescription>
            You can keep it in this kit&apos;s album or delete it for good.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button type="button" variant="destructive" onClick={() => onRemove(false)}>
            Delete photo
          </Button>
          <Button type="button" onClick={() => onRemove(true)}>
            Keep in album
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
