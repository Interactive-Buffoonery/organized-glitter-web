import { useRef } from 'react';
import { ProgressNoteDialog } from '@/components/projects/ProgressNoteDialog';
import { useAddNoteFlow } from '@/hooks/useAddNoteFlow';
import type { ProgressNoteDialogTarget } from '@/components/projects/ProgressNoteDialog';
import { feedback } from './mobile';

export function QuickLog({
  item,
  close,
  restore,
  openPhoto,
}: {
  item: ProgressNoteDialogTarget;
  close: () => void;
  restore: () => void;
  openPhoto: boolean;
}) {
  const savedScroll = useRef(window.scrollY);
  const { submitNote, isSubmitting } = useAddNoteFlow();
  return (
    <ProgressNoteDialog
      openPhoto={openPhoto}
      open
      onOpenChange={close}
      onCloseAutoFocus={event => {
        event.preventDefault();
        restore();
        window.scrollTo({ top: savedScroll.current, behavior: 'instant' });
      }}
      disabled={isSubmitting}
      target={item}
      onSubmit={async data => {
        await submitNote(item, data);
        feedback('success');
        close();
        return true;
      }}
    />
  );
}
