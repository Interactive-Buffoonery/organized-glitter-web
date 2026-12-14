import { useRef, useState } from 'react';
import { PencilLine } from 'lucide-react';
import { ProgressNoteDialog } from '@/components/projects/ProgressNoteDialog';
import { useAddNoteFlow } from '@/hooks/useAddNoteFlow';
import type { OverviewFeedItem } from '@/services/pocketbase/overview.service';

export function QuickLog({ item }: { item: OverviewFeedItem }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const savedScroll = useRef(0);
  const [open, setOpen] = useState(false);
  const { submitNote, isSubmitting } = useAddNoteFlow();
  return (
    <>
      <button
        type="button"
        className="preview-log"
        aria-label={'Log progress for ' + item.title}
        ref={trigger}
        onClick={() => {
          savedScroll.current = window.scrollY;
          setOpen(true);
        }}
      >
        <PencilLine size={18} aria-hidden />
        Log
      </button>
      {open && (
        <ProgressNoteDialog
          open
          onOpenChange={setOpen}
          onCloseAutoFocus={event => {
            event.preventDefault();
            if (!trigger.current?.isConnected) return;
            trigger.current.focus({ preventScroll: true });
            window.scrollTo({ top: savedScroll.current, behavior: 'instant' });
          }}
          disabled={isSubmitting}
          target={item}
          onSubmit={async data => {
            await submitNote(item, data);
            setOpen(false);
            return true;
          }}
        />
      )}
    </>
  );
}
