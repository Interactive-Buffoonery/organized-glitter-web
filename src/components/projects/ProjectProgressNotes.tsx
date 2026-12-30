import { ProgressPhotoImport } from '@/features/progress-photos/ProgressPhotoImport';
import React, { useState } from 'react';
import { SectionHeading } from '@/components/shared/Section';
import { createLogger } from '@/utils/logger';
import {
  useAddProgressNoteMutation,
  useDeleteProgressNoteImageMutation,
  useDeleteProgressNoteMutation,
  useUpdateProgressNoteMutation,
} from '@/hooks/mutations/useProjectDetailMutations';
import { useProgressNotesQuery } from '@/hooks/queries/useProgressNotes';
import type { ProgressNoteChanges, ProjectType } from '@/types/project';
import { DetailProgressFeed } from './timeline/DetailProgressFeed';
import { Skeleton } from '@/components/ui/skeleton';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ProgressNoteForm from './ProgressNoteForm';

import type { MarkdownString } from '@/types/markdown';
import { DetailSheet } from '@/components/shared/DetailSheet';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { photoThumbnailUrl } from '@/services/pocketbase/coloringThumbnails';

const logger = createLogger('ProjectProgressNotes');

interface ProjectProgressNotesProps {
  project: ProjectType;
  onChoosePhoto?: (noteId: string) => void;
  composerInputRef?: React.Ref<HTMLTextAreaElement>;
}

const PROGRESS_NOTE_SKELETON_KEYS = ['first', 'second', 'third'];

const ProjectProgressNotes: React.FC<ProjectProgressNotesProps> = ({
  project,
  composerInputRef,
  onChoosePhoto,
}) => {
  const { data: progressNotes = [], isLoading, error } = useProgressNotesQuery(project?.id || null);
  const addProgressNoteMutation = useAddProgressNoteMutation();
  const updateProgressNoteMutation = useUpdateProgressNoteMutation();
  const deleteProgressNoteMutation = useDeleteProgressNoteMutation();
  const deleteProgressNoteImageMutation = useDeleteProgressNoteImageMutation();

  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const handleAddNote = async (noteData: {
    date: string;
    content: MarkdownString;
    imageFile?: File;
    submissionId?: string;
  }) => {
    if (!project?.id) return false;

    try {
      await addProgressNoteMutation.mutateAsync({
        projectId: project.id,
        noteData,
      });
      setAddDialogOpen(false);
      return true;
    } catch (error) {
      logger.error('Error adding progress note:', error);
      return false;
    }
  };

  const handleUpdateNote = async (noteId: string, changes: ProgressNoteChanges) => {
    if (!project?.id) return;

    try {
      await updateProgressNoteMutation.mutateAsync({
        noteId,
        projectId: project.id,
        changes,
      });
    } catch (error) {
      logger.error('Error updating progress note:', error);
      throw error;
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!project?.id) return;

    try {
      await deleteProgressNoteMutation.mutateAsync({ noteId, projectId: project.id });
    } catch (error) {
      logger.error('Error deleting progress note:', error);
    }
  };

  const handleDeleteNoteImage = async (noteId: string) => {
    if (!project?.id) return;

    try {
      await deleteProgressNoteImageMutation.mutateAsync({ noteId, projectId: project.id });
    } catch (error) {
      logger.error('Error deleting progress note image:', error);
    }
  };

  const isEmpty = !isLoading && !error && progressNotes.length === 0;
  const showComposer = ['progress', 'onhold', 'completed'].includes(project.status);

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
          kind="kit"
          parentId={project.id}
          notes={progressNotes}
        />
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {PROGRESS_NOTE_SKELETON_KEYS.map(key => (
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
          {showComposer ? (
            <ProgressNoteForm
              target={{ kind: 'diamond-project', id: project.id }}
              onSubmit={handleAddNote}
              disabled={addProgressNoteMutation.isPending}
              variant="composer"
              composerInputRef={composerInputRef}
            />
          ) : (
            <Button
              type="button"
              variant="link"
              className="min-h-11 px-0"
              onClick={() => setAddDialogOpen(true)}
            >
              <Plus className="size-4" />
              Log progress
            </Button>
          )}
          {isEmpty && (
            <p className="text-muted-foreground mt-4 text-sm">
              Photos and notes you log will show up here.
            </p>
          )}

          {!isEmpty && (
            <DetailProgressFeed
              craft="kit"
              choosePhoto={
                onChoosePhoto ? { label: 'Set as cover', onChoose: onChoosePhoto } : undefined
              }
              progressNotes={progressNotes}
              onUpdateProgressNote={handleUpdateNote}
              onDeleteProgressNote={handleDeleteNote}
              onDeleteProgressNoteImage={handleDeleteNoteImage}
              disabled={
                updateProgressNoteMutation.isPending ||
                deleteProgressNoteMutation.isPending ||
                deleteProgressNoteImageMutation.isPending
              }
            />
          )}
        </div>
      )}

      <DetailSheet
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        title="Log progress"
        description={`Add progress to ${project.title}`}
        dismissible={!addProgressNoteMutation.isPending}
      >
        <div className="mb-4 flex items-center gap-3">
          {project.imageUrl && (
            <PrivateFileImage
              src={photoThumbnailUrl(project.imageUrl)}
              alt=""
              className="size-12 shrink-0 rounded-lg object-cover"
            />
          )}
          <div className="min-w-0 wrap-anywhere">
            <p className="font-semibold">{project.title}</p>
            <p className="text-muted-foreground text-sm">
              {[project.company, project.artist].filter(Boolean).join(', ')}
            </p>
          </div>
        </div>
        <ProgressNoteForm
          target={{ kind: 'diamond-project', id: project.id }}
          onSubmit={handleAddNote}
          disabled={addProgressNoteMutation.isPending}
          variant="composer"
        />
      </DetailSheet>
    </section>
  );
};

export default ProjectProgressNotes;
