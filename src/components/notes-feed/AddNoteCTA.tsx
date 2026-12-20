import { useState } from 'react';
import { Plus } from 'lucide-react';

import { NoteTargetPicker } from '@/components/notes-feed/NoteTargetPicker';
import { ProgressNoteDialog } from '@/components/projects/ProgressNoteDialog';
import { Button } from '@/components/ui/button';
import type { NotesFeedItem } from '@/hooks/queries/useNotesFeed';
import { useAddNoteFlow } from '@/hooks/useAddNoteFlow';
import type { VerticalToggles } from '@/services/pocketbase/dashboardSettings.service';
import { normalizeDateOnlyValue } from '@/utils/date/timezoneUtils';
import type { NoteDayRange } from '@/services/pocketbase/base/noteFeedScope';
import { noteScope } from './noteArchive';

interface AddNoteCTAProps {
  selected?: NotesFeedItem;
  verticals?: VerticalToggles;
  disabled?: boolean;
  enforceVisibility?: boolean;
  collectionIds?: string[] | null;
  dates?: NoteDayRange | null;
  validateScope?: () => Promise<boolean>;
  onSavedOutsideDates?: () => void;
}

export function AddNoteCTA({
  selected,
  verticals,
  disabled,
  enforceVisibility,
  collectionIds,
  dates,
  validateScope,
  onSavedOutsideDates,
}: AddNoteCTAProps) {
  const [open, setOpen] = useState(false);
  const { submitNote, isSubmitting } = useAddNoteFlow();
  const eligible =
    !enforceVisibility || !['archived', 'destashed'].includes(selected?.source.status ?? '');
  const scope = selected && eligible && noteScope(selected);
  const onSaved = (date: string) => {
    const day = normalizeDateOnlyValue(date);
    if (dates && (day < dates.from || day > dates.to)) onSavedOutsideDates?.();
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        className="rounded-full px-4 max-sm:min-h-11 sm:min-h-10 pointer-coarse:min-h-11"
        disabled={disabled}
        onClick={async () => {
          if (!validateScope || (await validateScope())) setOpen(true);
        }}
      >
        <Plus aria-hidden="true" className="size-4" />
        Add note
      </Button>

      {selected && scope && scope.craft === 'diamond' && !collectionIds ? (
        <ProgressNoteDialog
          open={open}
          onOpenChange={setOpen}
          onSubmit={async noteData => {
            await submitNote({ kind: 'diamond-project', id: scope.projectId }, noteData);
            setOpen(false);
            onSaved(noteData.date);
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
            scope && scope.craft === 'coloring'
              ? { kind: 'book', bookId: scope.sourceId }
              : { kind: 'targets' }
          }
          verticals={verticals}
          collectionIds={collectionIds}
          validateScope={validateScope}
          onSaved={onSaved}
        />
      )}
    </>
  );
}
