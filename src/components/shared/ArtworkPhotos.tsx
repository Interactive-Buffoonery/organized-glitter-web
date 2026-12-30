import { prefersPhotoSourceList } from '@/utils/ui/deviceDetection';
import { useRef, useState, type ReactNode } from 'react';
import { Check, ChevronLeft, Trash2 } from 'lucide-react';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import MarkdownContent from '@/components/notes/MarkdownContent';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/variants';
import { ALBUM_LIMIT } from '@/features/project-cover-album/coverAlbumCommands';
import { resolveFileUrl } from '@/lib/pocketbase';
import { cn } from '@/lib/utils';
import { notifyError, notifySuccess } from '@/lib/notifications/notify';
import { photoPreviewUrl } from '@/services/pocketbase/coloringThumbnails';
import { formatNoteDate } from '@/utils/date/timezoneUtils';
import { DetailSheet } from './DetailSheet';

type Attachment = { filename: string; noteId?: string };
type SavedPhoto = { filename: string; url: string; current: boolean; thumbnail?: string };
type Note = {
  id: string;
  date: string;
  content: string;
  imageFilename?: string;
  imageUrl?: string;
};
type Photo = Attachment & {
  url: string;
  thumbnail?: string;
  current?: boolean;
  label: string;
  date?: string;
  caption?: string;
};
type Props = {
  kind: 'kit' | 'page';
  saved: SavedPhoto[];
  notes: Note[];
  browse?: boolean;
  initialNoteId?: string;
  addPhoto: ReactNode;
  loading?: boolean;
  retry?: () => void;
  disabled?: boolean;
  onChoose: (photo: Attachment) => Promise<boolean>;
  onDelete: (filename: string) => Promise<boolean>;
  onClose: () => void;
  onLogProgress?: () => void;
};

export function ArtworkPhotos({
  kind,
  saved,
  notes,
  browse,
  initialNoteId,
  addPhoto,
  loading,
  retry,
  disabled,
  onChoose,
  onDelete,
  onClose,
  onLogProgress,
}: Props) {
  const main = kind === 'kit' ? 'cover' : 'main photo';
  const savedPhotos: Photo[] = saved.map((photo, index) => ({
    ...photo,
    label: photo.current ? `Current ${main}` : `Saved photo ${index + 1}`,
  }));
  const progress: Photo[] = notes.flatMap(note => {
    if (!note.imageUrl || !note.imageFilename) return [];
    const date = formatNoteDate(note.date, 'MMMM d, yyyy');
    return [
      {
        filename: note.imageFilename,
        noteId: note.id,
        url: note.imageUrl,
        thumbnail: resolveFileUrl(
          kind === 'kit' ? 'progress_notes' : 'coloring_page_progress_notes',
          note.id,
          note.imageFilename,
          '480x600f'
        ),
        label: `Progress photo, ${date}`,
        date,
        caption: note.content,
      },
    ];
  });
  const [choice, setChoice] = useState<Attachment | undefined>(() =>
    progress.find(p => p.noteId === initialNoteId)
  );
  const [opener] = useState(() => document.activeElement);
  const [pending, setPending] = useState(false);
  const logAfterClose = useRef(false);
  const lastButton = useRef<HTMLButtonElement | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const busy = disabled || pending;
  const selected = [...savedPhotos, ...progress].find(
    p => p.filename === choice?.filename && p.noteId === choice?.noteId
  );
  const preview = selected ?? savedPhotos.find(p => p.current);
  // Kit albums have no preview size, so keep the address the page already loaded.
  const inKitAlbum = kind === 'kit' && !preview?.current && !preview?.noteId;
  const full = kind === 'kit' ? saved.length > ALBUM_LIMIT : saved.length >= 99;
  const atLimit = full && !!selected?.noteId;
  const showGrid = () => {
    setChoice(undefined);
    requestAnimationFrame(() => lastButton.current?.focus({ preventScroll: true }));
  };
  const run = async (photo: Photo, remove = false) => {
    if (busy) return;
    setPending(true);
    try {
      if (remove) {
        if (await onDelete(photo.filename)) {
          showGrid();
          notifySuccess('Photo deleted');
        }
      } else if (await onChoose({ filename: photo.filename, noteId: photo.noteId })) {
        notifySuccess(kind === 'kit' ? 'Cover updated' : 'Main photo updated');
        onClose();
      }
    } catch (error) {
      notifyError(
        remove ? 'Could not delete photo' : 'Could not update photo',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setPending(false);
    }
  };
  const grid = (photos: Photo[]) => (
    <div className="grid grid-cols-3 gap-2">
      {photos.map(photo => (
        <button
          key={photo.noteId ?? photo.filename}
          type="button"
          aria-label={photo.label}
          aria-pressed={preview === photo}
          disabled={busy}
          onClick={event => {
            lastButton.current = event.currentTarget;
            setChoice({ filename: photo.filename, noteId: photo.noteId });
            requestAnimationFrame(() => {
              if (back.current?.offsetWidth) back.current.focus();
            });
          }}
          className={cn(
            'focus-visible:ring-ring group min-w-0 self-start rounded-xl text-left focus-visible:ring-2',
            preview === photo && 'text-primary'
          )}
        >
          <span
            className={cn(
              'bg-muted relative block aspect-square overflow-hidden rounded-xl',
              preview === photo && 'ring-primary ring-offset-background ring-2 ring-offset-2'
            )}
          >
            <PrivateFileImage
              src={photo.thumbnail ?? photo.url}
              loading="lazy"
              alt=""
              className="size-full object-cover"
            />
            {photo.current && (
              <span className="bg-background/95 absolute right-1 bottom-1 rounded-full p-1">
                <Check className="size-4" />
              </span>
            )}
          </span>
          {photo.current && (
            <span className="mt-1 block text-xs font-medium">
              {kind === 'kit' ? 'Cover' : 'Main photo'}
            </span>
          )}
          {photo.date && <span className="mt-1 block text-xs">{photo.date}</span>}
        </button>
      ))}
    </div>
  );
  return (
    <DetailSheet
      open
      gallery
      title={
        <span className="flex items-center gap-2">
          {selected && (
            <button
              ref={back}
              type="button"
              aria-label="Back to photos"
              disabled={busy}
              onClick={showGrid}
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'icon-touch' }),
                '-ml-2 sm:hidden'
              )}
            >
              <ChevronLeft />
            </button>
          )}
          {selected && <span className="sm:hidden">Preview</span>}
          <span className={selected ? 'max-sm:hidden' : undefined}>
            {browse ? 'Photos' : kind === 'kit' ? 'Choose a cover' : 'Choose a main photo'}
          </span>
        </span>
      }
      description="Choose from saved photos or progress notes."
      dismissible={!busy}
      onCloseAutoFocus={event => {
        if (logAfterClose.current && onLogProgress) {
          event.preventDefault();
          onLogProgress();
          return;
        }
        if (!(opener instanceof HTMLElement) || !opener.isConnected || opener === document.body)
          return;
        event.preventDefault();
        opener.focus({ preventScroll: true });
      }}
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <div className="grid min-h-0 flex-1 sm:grid-cols-2">
        <div
          className={cn(
            'min-h-0 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6',
            selected && 'max-sm:hidden'
          )}
        >
          <div
            className={cn(
              'mb-3 flex min-h-11 gap-2',
              prefersPhotoSourceList() ? 'flex-col' : 'items-center justify-between'
            )}
          >
            <h3 className="font-semibold">Saved photos</h3>
            <fieldset disabled={busy} className="min-w-0">
              {addPhoto}
            </fieldset>
          </div>
          {saved.length ? (
            grid(savedPhotos)
          ) : (
            <p className="text-muted-foreground text-sm">No saved photos yet.</p>
          )}
          <div className="mt-7 mb-3 flex min-h-11 flex-wrap items-center justify-between gap-x-2">
            <h3 className="font-semibold">From progress notes</h3>
            {browse && onLogProgress && (
              <Button
                type="button"
                variant="link"
                className="min-h-11 px-0"
                disabled={busy}
                onClick={() => {
                  logAfterClose.current = true;
                  onClose();
                }}
              >
                Log progress
              </Button>
            )}
          </div>
          {retry && (
            <Button type="button" variant="link" onClick={retry}>
              Retry loading photos
            </Button>
          )}
          {progress.length
            ? grid(progress)
            : !retry && (
                <p className="text-muted-foreground text-sm">
                  {loading ? 'Loading photos…' : 'No progress photos yet.'}
                </p>
              )}
        </div>
        <div
          className={cn(
            'bg-muted/40 flex min-h-0 min-w-0 flex-col px-4 sm:px-6',
            !selected && 'max-sm:hidden'
          )}
        >
          {preview ? (
            <>
              <div key={preview.filename} className="min-h-0 flex-1 overflow-y-auto py-4">
                <PrivateFileImage
                  src={inKitAlbum ? preview.url : photoPreviewUrl(preview.url)}
                  alt={preview.label}
                  className="mx-auto max-h-[40dvh] w-full rounded-xl object-contain sm:max-h-[58dvh]"
                />
                <p className="mt-4 mb-2 font-semibold">{preview.date ?? preview.label}</p>
                {preview.caption && (
                  <MarkdownContent
                    content={preview.caption}
                    className="text-sm [overflow-wrap:anywhere]"
                  />
                )}
                {atLimit && (
                  <p role="alert" className="text-sm">
                    Saved photos are full. Remove a saved photo to make room.
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center justify-between gap-2 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
                {!preview.noteId && (!preview.current || kind === 'page') && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-touch"
                        className="text-destructive-text"
                        aria-label="Delete photo"
                        disabled={busy}
                      >
                        <Trash2 />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this photo?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This removes the saved photo from this {kind}.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          className={buttonVariants({ variant: 'destructive' })}
                          onClick={() => void run(preview, true)}
                        >
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
                {!preview.current && (
                  <Button
                    type="button"
                    className="ml-auto min-h-11"
                    disabled={busy || atLimit}
                    onClick={() => void run(preview)}
                  >
                    Set as {main}
                  </Button>
                )}
              </div>
            </>
          ) : (
            <p className="text-muted-foreground m-auto text-sm">Select a photo to preview it.</p>
          )}
        </div>
      </div>
    </DetailSheet>
  );
}
