import { ArtworkPhotos } from '@/components/shared/ArtworkPhotos';
import type { PhotoRequest } from '@/components/shared/ArtworkActions';
import { useProgressNotesQuery } from '@/hooks/queries/useProgressNotes';
import { useProjectCoverAlbum } from '@/hooks/mutations/useProjectCoverAlbum';
import { useProgressPhoto } from '@/hooks/mutations/useProgressPhoto';
import { resolveFileUrl } from '@/lib/pocketbase';
import { photoThumbnailUrl } from '@/services/pocketbase/coloringThumbnails';
import type { ProjectType } from '@/types/project';
import ProjectCoverImageEditor from './ProjectCoverImageEditor';

export default function KitPhotos({
  project,
  request,
  onClose,
  onLogProgress,
}: {
  project: ProjectType;
  request: PhotoRequest;
  onClose: () => void;
  onLogProgress?: () => void;
}) {
  const notes = useProgressNotesQuery(project.id);
  const album = useProjectCoverAlbum(project.id);
  const copy = useProgressPhoto('kit', project.id);
  const saved = (project.album ?? []).map(filename => ({
    filename,
    current: false,
    url: resolveFileUrl('projects', project.id, filename),
    thumbnail: resolveFileUrl('projects', project.id, filename, '200x200'),
  }));
  if (project.imageUrl)
    saved.unshift({
      filename: project.imageFilename ?? '',
      current: true,
      url: project.imageUrl,
      thumbnail: photoThumbnailUrl(project.imageUrl),
    });
  return (
    <ArtworkPhotos
      kind="kit"
      saved={saved}
      notes={notes.data ?? []}
      initialNoteId={request.noteId}
      browse={request.mode === 'browse'}
      loading={notes.isFetching}
      retry={notes.isError ? () => void notes.refetch() : undefined}
      addPhoto={
        <ProjectCoverImageEditor project={project} mode={project.imageUrl ? 'album' : 'cover'} />
      }
      onClose={onClose}
      onLogProgress={onLogProgress}
      onChoose={async ({ filename, noteId }) => {
        if (noteId)
          await copy.mutateAsync({ filename, noteId, expectedPhoto: project.imageFilename ?? '' });
        else await album.mutateAsync({ type: 'set-cover', filename });
        return true;
      }}
      onDelete={async filename => {
        await album.mutateAsync({ type: 'delete-photo', filename });
        return true;
      }}
    />
  );
}
