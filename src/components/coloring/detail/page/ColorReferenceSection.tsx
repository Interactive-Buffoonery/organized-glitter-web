import { useEffect, useRef, useState } from 'react';
import { PhotoSourceMenu } from '@/components/image/PhotoSourceMenu';
import { ChevronLeft, ChevronRight, ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { DetailSheet } from '@/components/shared/DetailSheet';
import { DialogTrigger } from '@/components/ui/dialog';
import { captureSessionIdentity } from '@/services/auth/sessionIdentity';
import { reportPhotoPreparationFailure } from '@/services/photoPreparationAnalytics';
import { useAuth } from '@/hooks/useAuth';
import { useConfirmationDialog } from '@/hooks/useConfirmationDialog';
import {
  useColorReference,
  useColorReferenceImages,
} from '@/hooks/queries/coloring/useColorReference';
import { useSaveColorReference } from '@/hooks/mutations/coloring/useSaveColorReference';
import type { ColorReferenceKind } from '@/services/pocketbase/colorReferences.service';
import { notifyError, notifySuccess } from '@/lib/notifications';
import { prepareColorReferenceImage } from '@/utils/image/colorReferenceImage';
import { IMAGE_ACCEPT_ATTRIBUTE } from '@/utils/image/imagePolicy';
import { ColorReferenceViewer } from './ColorReferenceViewer';

const MAX_PHOTOS = 100;
const MAX_UPLOAD_BYTES = 190 * 1024 * 1024;
const UPLOAD_LIMIT_MESSAGE = 'Choose fewer photos for this upload, up to 190 MB at a time.';
const COPY = {
  strip: { photo: 'strip photo', empty: 'No photo of the strip yet', hint: null },
  swatch: {
    photo: 'swatch photo',
    empty: 'No swatch photo yet',
    hint: 'Add a photo of your swatch sheet for this page.',
  },
} as const;

export function ColorReferenceSection({
  pageId,
  kind,
}: {
  pageId: string;
  kind: ColorReferenceKind;
}) {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <ColorReferenceEditor
      key={`${user.id}:${pageId}:${kind}`}
      pageId={pageId}
      userId={user.id}
      kind={kind}
    />
  );
}

function ColorReferenceEditor({
  pageId,
  userId,
  kind,
}: {
  pageId: string;
  userId: string;
  kind: ColorReferenceKind;
}) {
  const copy = COPY[kind];
  const photoLimitMessage = `A page can have up to ${MAX_PHOTOS} ${copy.photo}s. Remove a photo before adding more.`;
  const query = useColorReference(pageId, userId, kind);
  const images = useColorReferenceImages(query.data, userId);
  const save = useSaveColorReference(pageId, userId, kind);
  const [shown, setShown] = useState(0);
  const { confirmDelete, ConfirmationDialog } = useConfirmationDialog();
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState('');
  const baseline = useRef('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadNeedsRetry, setUploadNeedsRetry] = useState(false);
  const [files, setFiles] = useState<Array<{ file: File; url: string }>>([]);
  const [preparing, setPreparing] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const active = useRef(true);
  const busy = useRef(false);
  const filesRef = useRef(files);
  const noteButton = useRef<HTMLDivElement>(null);
  const requestId = useRef('');
  const noteInput = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editing) noteInput.current?.focus();
  }, [editing]);
  const libraryInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      filesRef.current.forEach(item => URL.revokeObjectURL(item.url));
    };
  }, []);
  const clearFiles = () => {
    filesRef.current.forEach(item => URL.revokeObjectURL(item.url));
    filesRef.current = [];
    setFiles([]);
    setUploadNeedsRetry(false);
    requestId.current = crypto.randomUUID();
  };
  const chooseFiles = async (selected: File[]) => {
    if (busy.current || preparing || uploadNeedsRetry) return;
    if ((query.data?.photos.length ?? 0) + filesRef.current.length + selected.length > MAX_PHOTOS) {
      notifyError(photoLimitMessage);
      setSaveError(photoLimitMessage);
      return;
    }
    setSaveError(null);
    const session = captureSessionIdentity();
    setPreparing(true);
    const prepared: Array<{ file: File; url: string }> = [];
    let prepareFailure: string | null = null;
    let preparedBytes = filesRef.current.reduce((size, item) => size + item.file.size, 0);
    for (const input of selected) {
      try {
        const file = await prepareColorReferenceImage(input);
        if (!active.current) break;
        if (preparedBytes + file.size > MAX_UPLOAD_BYTES) {
          notifyError(UPLOAD_LIMIT_MESSAGE);
          setSaveError(UPLOAD_LIMIT_MESSAGE);
          break;
        }
        preparedBytes += file.size;
        prepared.push({ file, url: URL.createObjectURL(file) });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not read this photo.';
        if (active.current) notifyError(message);
        prepareFailure = message;
      }
    }
    if (!active.current) {
      prepared.forEach(item => URL.revokeObjectURL(item.url));
      return;
    }
    if (prepareFailure && session.accountId === userId) {
      reportPhotoPreparationFailure(
        session,
        kind === 'strip' ? 'color_strip' : 'swatch',
        prepared.length > 0
      );
    }
    // Only surface a persistent error when the selection left the user with nothing to save.
    if (prepareFailure && prepared.length === 0) setSaveError(prepareFailure);
    requestId.current = crypto.randomUUID();
    filesRef.current = [...filesRef.current, ...prepared];
    setFiles(filesRef.current);
    setPreparing(false);
  };
  const runSave = async (change: Parameters<typeof save.mutateAsync>[0], onSaved: () => void) => {
    if (busy.current || !active.current) return;
    setSaveError(null);
    if (change.action === 'photos' && !uploadNeedsRetry) {
      if (change.files.length + (query.data?.photos.length ?? 0) > MAX_PHOTOS) {
        const message = photoLimitMessage;
        notifyError(message);
        setSaveError(message);
        return;
      }
      if (change.files.reduce((size, file) => size + file.size, 0) > MAX_UPLOAD_BYTES) {
        const message = UPLOAD_LIMIT_MESSAGE;
        notifyError(message);
        setSaveError(message);
        return;
      }
    }
    busy.current = true;
    try {
      await save.mutateAsync(change);
      if (active.current) {
        onSaved();
        notifySuccess('Color reference saved.');
      }
    } catch (error) {
      if (active.current) {
        const status =
          error && typeof error === 'object' && 'status' in error ? error.status : undefined;
        if (change.action === 'photos') {
          setUploadNeedsRetry(
            previous => previous || typeof status !== 'number' || status === 0 || status >= 500
          );
        }
        const message = error instanceof Error ? error.message : 'Could not save. Try again.';
        notifyError(message);
        setSaveError(message);
      }
    } finally {
      busy.current = false;
    }
  };
  const closeUpload = () => {
    setUploadOpen(false);
    clearFiles();
    setSaveError(null);
    if (uploadNeedsRetry) void query.refetch();
  };
  const finishNotes = () => {
    setEditing(false);
    requestAnimationFrame(() => noteButton.current?.querySelector('button')?.focus());
  };
  const disabled = query.isPending || query.isError || save.isPending;
  const photoCount = query.data?.photos.length ?? 0;
  const current = Math.max(0, Math.min(shown, photoCount - 1));
  const currentFilename = query.data?.photos[current];
  const currentImage = images.data?.find(image => image.filename === currentFilename);
  const addPhotoTrigger = (className?: string) => (
    <DialogTrigger asChild>
      <Button type="button" variant="outline" className={className} disabled={disabled}>
        <ImagePlus className="size-4" aria-hidden="true" />
        Add photo
      </Button>
    </DialogTrigger>
  );
  return (
    <div className="space-y-3">
      {saveError && !editing && !uploadOpen && (
        <p role="alert" className="text-destructive-text text-sm">
          {saveError}
        </p>
      )}
      {query.isPending && <p role="status">Loading color reference…</p>}
      {query.isError && (
        <div role="alert">
          Could not load the color reference.{' '}
          <Button type="button" variant="link" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {images.isError && (
        <p role="alert">
          Could not load photos.{' '}
          <Button type="button" variant="link" onClick={() => void images.refetch()}>
            Try again
          </Button>
        </p>
      )}
      <DetailSheet
        title={`Add ${copy.photo}s`}
        description="Choose photos to preview before saving."
        trigger={
          <>
            {photoCount ? (
              <div className="space-y-2">
                {currentImage ? (
                  <ColorReferenceViewer
                    {...currentImage}
                    thumbnail={currentImage.tile}
                    index={current + 1}
                    label={copy.photo}
                  />
                ) : (
                  <div aria-hidden="true" className="bg-muted h-56 animate-pulse rounded-md" />
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="link"
                    className="text-muted-foreground hover:text-destructive-text min-h-11 px-0"
                    disabled={disabled || !currentFilename}
                    aria-label={`Remove ${copy.photo} ${current + 1}`}
                    onClick={async () => {
                      if (!currentFilename) return;
                      if (await confirmDelete(`Remove this ${copy.photo}?`)) {
                        if (active.current)
                          void runSave({ action: 'remove', filename: currentFilename }, () => {});
                      }
                    }}
                  >
                    Remove
                  </Button>
                  {addPhotoTrigger()}
                  {photoCount > 1 ? (
                    <div className="ml-auto flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-11"
                        aria-label="Previous photo"
                        disabled={current === 0}
                        onClick={() => setShown(current - 1)}
                      >
                        <ChevronLeft aria-hidden="true" />
                      </Button>
                      <span aria-live="polite" className="text-sm tabular-nums">
                        {current + 1} of {photoCount}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-11"
                        aria-label="Next photo"
                        disabled={current === photoCount - 1}
                        onClick={() => setShown(current + 1)}
                      >
                        <ChevronRight aria-hidden="true" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : !query.isPending && !query.isError ? (
              <div className="bg-muted/30 flex min-h-36 flex-col items-center justify-center gap-3 rounded-2xl border px-4 py-6 text-center">
                <div className="space-y-1">
                  <p className="text-muted-foreground text-sm">{copy.empty}</p>
                  {copy.hint ? <p className="text-muted-foreground text-sm">{copy.hint}</p> : null}
                </div>
                {addPhotoTrigger()}
              </div>
            ) : null}
          </>
        }
        open={uploadOpen}
        onOpenChange={open => {
          if (!busy.current && !preparing) {
            if (open) setUploadOpen(true);
            else closeUpload();
          }
        }}
      >
        <div className="space-y-4">
          <input
            ref={libraryInput}
            data-photo-source=""
            disabled={preparing || save.isPending || uploadNeedsRetry}
            type="file"
            accept={IMAGE_ACCEPT_ATTRIBUTE}
            multiple
            className="hidden"
            aria-label={`Choose ${copy.photo}s`}
            onChange={event => {
              void chooseFiles(Array.from(event.target.files ?? []));
              event.target.value = '';
            }}
          />
          <input
            ref={cameraInput}
            disabled={preparing || save.isPending || uploadNeedsRetry}
            type="file"
            accept={IMAGE_ACCEPT_ATTRIBUTE}
            capture="environment"
            className="hidden"
            aria-label={`Take a ${copy.photo}`}
            onChange={event => {
              void chooseFiles(Array.from(event.target.files ?? []));
              event.target.value = '';
            }}
          />
          <div className="flex flex-wrap gap-2">
            <PhotoSourceMenu
              inputRef={libraryInput}
              onGooglePhoto={file => void chooseFiles([file])}
              disabled={preparing || save.isPending || uploadNeedsRetry}
              multiple
            >
              <Button
                type="button"
                variant="glass"
                disabled={preparing || save.isPending || uploadNeedsRetry}
              >
                Choose photos
              </Button>
            </PhotoSourceMenu>
            <Button
              type="button"
              variant="glass"
              disabled={preparing || save.isPending || uploadNeedsRetry}
              onClick={() => cameraInput.current?.click()}
            >
              Take photo
            </Button>
          </div>
          {preparing && <p role="status">Preparing photos…</p>}
          <div className="grid grid-cols-2 gap-3">
            {files.map((item, index) => (
              <div key={item.url}>
                <img
                  src={item.url}
                  alt={`Selected ${copy.photo} ${index + 1}`}
                  className="h-40 w-full object-contain"
                />
                <Button
                  type="button"
                  variant="ghost"
                  disabled={save.isPending || preparing || uploadNeedsRetry}
                  aria-label={`Remove selected photo ${index + 1}`}
                  onClick={() => {
                    URL.revokeObjectURL(item.url);
                    requestId.current = crypto.randomUUID();
                    filesRef.current = filesRef.current.filter(value => value !== item);
                    setFiles(filesRef.current);
                  }}
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
          {saveError && (
            <p role="alert" className="text-destructive-text text-sm">
              {saveError}
            </p>
          )}
          {uploadNeedsRetry && (
            <p role="status" className="text-sm">
              The upload could not be confirmed. Retry these photos before changing the selection.
            </p>
          )}
          <div className="bg-background sticky bottom-0 flex justify-end gap-2 py-2">
            <Button
              type="button"
              variant="ghost"
              disabled={save.isPending || preparing}
              onClick={closeUpload}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!files.length || save.isPending || preparing}
              onClick={() =>
                void runSave(
                  {
                    action: 'photos',
                    files: files.map(item => item.file),
                    requestId: requestId.current,
                  },
                  () => {
                    clearFiles();
                    setUploadOpen(false);
                  }
                )
              }
            >
              {save.isPending ? 'Saving…' : uploadNeedsRetry ? 'Retry photos' : 'Save photos'}
            </Button>
          </div>
        </div>
      </DetailSheet>
      {query.data?.notes && !editing && (
        <p className="text-sm [overflow-wrap:anywhere] whitespace-pre-wrap">{query.data.notes}</p>
      )}
      {editing ? (
        <div className="space-y-2">
          <label htmlFor={`color-reference-notes-${kind}`} className="text-sm">
            Color notes
          </label>
          <Textarea
            ref={noteInput}
            data-color-draft={notes !== baseline.current || undefined}
            id={`color-reference-notes-${kind}`}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={notes}
            onChange={event => {
              setNotes(event.target.value);
              setSaveError(null);
            }}
            rows={5}
            maxLength={100000}
            disabled={save.isPending}
          />
          {saveError && (
            <p role="alert" className="text-destructive-text text-sm">
              {saveError}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="link"
              disabled={save.isPending}
              onClick={() =>
                void runSave(
                  { action: 'notes', notes, baselineNotes: baseline.current },
                  finishNotes
                )
              }
            >
              Save
            </Button>
            <Button type="button" variant="link" disabled={save.isPending} onClick={finishNotes}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div ref={noteButton}>
          <Button
            type="button"
            variant="link"
            className="h-auto px-0"
            disabled={disabled}
            onClick={() => {
              const value = query.data?.notes ?? '';
              setNotes(value);
              baseline.current = value;
              setEditing(true);
            }}
          >
            {query.data?.notes ? 'Edit note' : 'Add note'}
          </Button>
        </div>
      )}
      <ConfirmationDialog />
    </div>
  );
}
