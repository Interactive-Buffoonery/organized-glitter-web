import { useState } from 'react';
import { Plus } from 'lucide-react';

import { NoteTargetPicker } from '@/components/notes-feed/NoteTargetPicker';
import { ProgressNoteDialog } from '@/components/projects/ProgressNoteDialog';
import { Button } from '@/components/ui/button';
import type { NotesFeedItem } from '@/hooks/queries/useNotesFeed';
import { useAddNoteFlow } from '@/hooks/useAddNoteFlow';
import type { VerticalToggles } from '@/services/pocketbase/dashboardSettings.service';
import { noteScope } from './noteArchive';

interface AddNoteCTAProps {
  selected?: NotesFeedItem;
  verticals?: VerticalToggles;
}

export function AddNoteCTA({ selected, verticals }: AddNoteCTAProps) {
  const [open, setOpen] = useState(false);
  const { submitNote, isSubmitting } = useAddNoteFlow();
  const scope = selected && noteScope(selected);

  return (
    <>
      <Button
        type="button"
        size="sm"
        className="rounded-full px-4 max-sm:min-h-11 sm:min-h-10 pointer-coarse:min-h-11"
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden="true" className="size-4" />
        Add note
      </Button>

      {selected && scope?.craft === 'diamond' ? (
        <ProgressNoteDialog
          open={open}
          onOpenChange={setOpen}
          onSubmit={async noteData => {
            await submitNote({ kind: 'diamond-project', id: scope.projectId }, noteData);
            setOpen(false);
            return true;
          }}
          disabled={isSubmitting}
          target={{
            id: scope.projectId,
            kind: 'diamond-project',
            title: selected.source.title,
            subtitle: 'Diamond painting',
            thumbnailUrl: selected.source.coverUrl ?? null,
          }}
        />
      ) : (
        <NoteTargetPicker
          open={open}
          onOpenChange={setOpen}
          mode={
            scope?.craft === 'coloring'
              ? { kind: 'book', bookId: scope.sourceId }
              : { kind: 'targets' }
          }
          verticals={verticals}
        />
      )}
    </>
  );
}
