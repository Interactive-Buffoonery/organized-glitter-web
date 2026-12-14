import { useRef, useState } from 'react';
import { PencilLine } from 'lucide-react';
import { ProgressNoteDialog } from '@/components/projects/ProgressNoteDialog';
import { useAddNoteFlow } from '@/hooks/useAddNoteFlow';
import type { OverviewFeedItem } from '@/services/pocketbase/overview.service';

export function QuickLog({ item }: { item: OverviewFeedItem }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const savedScroll = useRef(0);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="text-link hover:bg-secondary focus-visible:ring-ring/50 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[15px] font-bold focus-visible:ring-[3px] focus-visible:outline-none"
        aria-label={'Log progress for ' + item.title}
        ref={trigger}
        onClick={() => {
          savedScroll.current = window.scrollY;
          setOpen(true);
        }}
      >
        <PencilLine size={16} aria-hidden />
        Log
      </button>
      {open && (
        <LogDialog
          item={item}
          close={() => setOpen(false)}
          restore={() => {
            if (!trigger.current?.isConnected) return;
            trigger.current.focus({ preventScroll: true });
            window.scrollTo({ top: savedScroll.current, behavior: 'instant' });
          }}
        />
      )}
    </>
  );
}

function LogDialog({
  item,
  close,
  restore,
}: {
  item: OverviewFeedItem;
  close: () => void;
  restore: () => void;
}) {
  const { submitNote, isSubmitting } = useAddNoteFlow();
  return (
    <ProgressNoteDialog
      open
      onOpenChange={close}
      onCloseAutoFocus={event => {
        event.preventDefault();
        restore();
      }}
      disabled={isSubmitting}
      target={item}
      onSubmit={async data => {
        await submitNote(item, data);
        close();
        return true;
      }}
    />
  );
}
