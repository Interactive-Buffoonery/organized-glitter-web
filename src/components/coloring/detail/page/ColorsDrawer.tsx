import { useRef, useState } from 'react';
import { DetailSheet } from '@/components/shared/DetailSheet';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import type { ColorKey } from '@/services/pocketbase/colorKeys.service';
import type { ColorReferenceKind } from '@/services/pocketbase/colorReferences.service';
import { ColorKeyPhotos } from './ColorKeyPhotos';
import { ColorKeySection } from './colorKeys/ColorKeySection';

export default function ColorsDrawer({
  pageId,
  bookLabel,
  initialKind,
  initialRow,
  onClose,
}: {
  pageId: string;
  bookLabel: string;
  initialRow?: ColorKey;
  initialKind?: ColorReferenceKind;
  onClose: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const editor = useRef<HTMLDivElement>(null);
  return (
    <DetailSheet
      open
      fill
      title="Edit colors"
      description={bookLabel}
      onEscapeKeyDown={event => {
        if (editor.current?.querySelector('form')) event.preventDefault();
      }}
      onOpenChange={next => {
        if (!next) {
          if (editor.current?.querySelector('[data-color-draft]')) setConfirm(true);
          else onClose();
        }
      }}
    >
      <div ref={editor}>
        <ColorKeySection
          initialRow={initialRow}
          pageId={pageId}
          bookLabel={bookLabel}
          photos={<ColorKeyPhotos pageId={pageId} initialKind={initialKind} />}
        />
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close colors?</AlertDialogTitle>
            <AlertDialogDescription>Any unsaved changes will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={onClose}>Close colors</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DetailSheet>
  );
}
