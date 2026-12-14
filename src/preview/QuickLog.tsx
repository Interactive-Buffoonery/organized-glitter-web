import { useRef } from 'react';
import { PencilLine } from 'lucide-react';
import { ProgressNoteDialog } from '@/components/projects/ProgressNoteDialog';
import { useAddNoteFlow } from '@/hooks/useAddNoteFlow';
import type { OverviewFeedItem } from '@/services/pocketbase/overview.service';

import type { LogMode } from '@/components/overview/HomeRowActions';
import { feedback } from './mobile';
export function QuickLog({
  item,
  mode,
  open,
  close,
  hidden,
}: {
  item: OverviewFeedItem;
  mode: LogMode | null;
  open: () => void;
  close: () => void;
  hidden: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        type="button"
        hidden={hidden}
        className="text-link hover:bg-secondary focus-visible:ring-ring/50 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[15px] font-bold focus-visible:ring-[3px] focus-visible:outline-none [&[hidden]]:hidden"
        aria-label={'Log progress for ' + item.title}
        ref={trigger}
        onClick={() => {
          open();
        }}
      >
        <PencilLine size={16} aria-hidden />
        Log
      </button>
      {mode && (
        <LogDialog
          item={item}
          close={close}
          openPhoto={mode === 'photo'}
          restore={() => {
            if (!trigger.current?.isConnected) return;
            trigger.current.focus({ preventScroll: true });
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
  openPhoto,
}: {
  item: OverviewFeedItem;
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
