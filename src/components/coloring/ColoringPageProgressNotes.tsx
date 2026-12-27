import { ProgressPhotoImport } from '@/features/progress-photos/ProgressPhotoImport';
import { useMemo, type Ref } from 'react';
import { SectionHeading } from '@/components/shared/Section';

import { DetailProgressFeed } from '@/components/projects/timeline/DetailProgressFeed';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useAddColoringPageProgressNoteMutation,
  useDeleteColoringPageProgressNoteImageMutation,
  useDeleteColoringPageProgressNoteMutation,
  useUpdateColoringPageProgressNoteMutation,
} from '@/hooks/mutations/coloring/useColoringPageProgressNotes';
import { useColoringPageProgressNotes } from '@/hooks/queries/coloring/useColoringPageProgressNotes';
import ProgressNoteForm from '@/components/projects/ProgressNoteForm';
import type { MarkdownString } from '@/types/markdown';
import type { ProgressNote, ProgressNoteChanges } from '@/types/project';
import { createLogger } from '@/utils/logger';

const logger = createLogger('ColoringPageProgressNotes');
const COLORING_PROGRESS_NOTE_SKELETON_KEYS = ['first', 'second', 'third'];

interface ColoringPageProgressNotesProps {
  pageId: string;
  onChoosePhoto?: (noteId: string) => void;
  composerInputRef?: Ref<HTMLTextAreaElement>;
}

export function ColoringPageProgressNotes({
  pageId,
  composerInputRef,
  onChoosePhoto,
}: ColoringPageProgressNotesProps) {
  const { data: pageNotes = [], isLoading, error } = useColoringPageProgressNotes(pageId);
  const addNote = useAddColoringPageProgressNoteMutation();
  const updateNote = useUpdateColoringPageProgressNoteMutation();
  const deleteNote = useDeleteColoringPageProgressNoteMutation();
  const deleteNoteImage = useDeleteColoringPageProgressNoteImageMutation();

  const progressNotes = useMemo<ProgressNote[]>(
    () =>
      pageNotes.map(note => ({
        id: note.id,
        projectId: note.pageId,
        content: note.content,
        date: note.date,
        imageUrl: note.imageUrl,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
      })),
    [pageNotes]
  );

  const handleAddNote = async (noteData: {
    date: string;
    content: MarkdownString;
    imageFile?: File;
    submissionId?: string;
  }) => {
    try {
      await addNote.mutateAsync({ pageId, noteData });
      return true;
    } catch (error) {
      logger.error('Error adding coloring page progress note:', error);
      return false;
    }
  };

  const handleUpdateNote = async (noteId: string, changes: ProgressNoteChanges) => {
    try {
      await updateNote.mutateAsync({ noteId, pageId, changes });
    } catch (error) {
      logger.error('Error updating coloring page progress note:', error);
      throw error;
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await deleteNote.mutateAsync({ noteId, pageId });
    } catch (error) {
      logger.error('Error deleting coloring page progress note:', error);
    }
  };

  const handleDeleteNoteImage = async (noteId: string) => {
    try {
      await deleteNoteImage.mutateAsync({ noteId, pageId });
    } catch (error) {
      logger.error('Error deleting coloring page progress note image:', error);
    }
  };

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3">
        <SectionHeading>
          Progress
          <span className="sr-only">
            , {progressNotes.length} {progressNotes.length === 1 ? 'entry' : 'entries'}
          </span>
        </SectionHeading>
        <ProgressPhotoImport
          disabled={isLoading || !!error}
          kind="page"
          parentId={pageId}
          notes={pageNotes}
        />
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {COLORING_PROGRESS_NOTE_SKELETON_KEYS.map(key => (
            <div key={key} className="flex gap-x-4">
              <Skeleton className="size-12 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-[250px]" />
                <Skeleton className="h-4 w-[200px]" />
                <Skeleton className="h-3 w-[100px]" />
              </div>
            </div>
          ))}
        </div>
      ) : error && progressNotes.length === 0 ? (
        <div className="text-destructive-text py-8 text-center">
          <p>Error loading progress notes. Please try again.</p>
        </div>
      ) : (
        <div>
          <ProgressNoteForm
            target={{ kind: 'coloring-page', id: pageId }}
            variant="coloring-composer"
            composerInputRef={composerInputRef}
            onSubmit={handleAddNote}
            disabled={addNote.isPending}
          />
          {progressNotes.length === 0 && (
            <p className="text-muted-foreground mt-4 text-sm">
              Photos and notes you log will show up here.
            </p>
          )}
          {progressNotes.length > 0 && (
            <DetailProgressFeed
              craft="coloring"
              choosePhoto={
                onChoosePhoto ? { label: 'Set as main photo', onChoose: onChoosePhoto } : undefined
              }
              progressNotes={progressNotes}
              onUpdateProgressNote={handleUpdateNote}
              onDeleteProgressNote={handleDeleteNote}
              onDeleteProgressNoteImage={handleDeleteNoteImage}
              disabled={updateNote.isPending || deleteNote.isPending || deleteNoteImage.isPending}
            />
          )}
        </div>
      )}
    </section>
  );
}
