import { useId, useMemo, useRef, useState } from 'react';
import { PhotoSourceMenu } from '@/components/image/PhotoSourceMenu';
import { X } from 'lucide-react';

import {
  DraftPhotoReminder,
  DraftRecoveryPanel,
  DraftStorageError,
} from '@/components/drafts/DraftRecoveryPanel';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { Button } from '@/components/ui/button';
import { getDateFieldSelectedDate } from '@/components/ui/date-field-utils';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import RichTextEditor from '@/components/notes/RichTextEditor.lazy';
import { useAuth } from '@/hooks/useAuth';
import { useRecoverableDraft } from '@/hooks/drafts/useRecoverableDraft';
import { useDirtyFormGuard } from '@/hooks/useDirtyFormGuard';
import { useKeyboardSafeViewportStyle } from '@/hooks/useKeyboardSafeViewportStyle';
import { useProgressNoteForm } from '@/hooks/useProgressNoteForm';
import { photoPreviewUrl } from '@/services/pocketbase/coloringThumbnails';
import type { ProgressNote, ProgressNoteChanges } from '@/types/project';

import { DateInput } from './ProgressNoteForm/DateInput';
import { ImageUpload } from './ProgressNoteForm/ImageUpload';
import { ProgressNoteCropDialog } from './ProgressNoteForm/ProgressNoteCropDialog';

type DraftValues = Pick<ProgressNoteChanges, 'content' | 'date'> & { photo?: boolean };

function isDraft(value: unknown): value is DraftValues {
  return (
    typeof value === 'object' &&
    value !== null &&
    (!('content' in value) || typeof value.content === 'string') &&
    (!('date' in value) || typeof value.date === 'string') &&
    (!('photo' in value) || typeof value.photo === 'boolean')
  );
}

interface ProgressNoteEditDrawerProps {
  note: ProgressNote;
  craft: 'kit' | 'coloring';
  isPhone: boolean;
  onSave: (noteId: string, changes: ProgressNoteChanges) => Promise<void>;
  onClose: () => void;
  returnFocus: HTMLButtonElement | null;
}

const EMPTY_DRAFT: DraftValues = {};

export function ProgressNoteEditDrawer({
  note,
  craft,
  isPhone,
  onSave,
  onClose,
  returnFocus,
}: ProgressNoteEditDrawerProps) {
  const { user } = useAuth();
  const [ownerAccountId] = useState(() => user?.id);
  const phoneStyle = useKeyboardSafeViewportStyle(isPhone);
  const fileInput = useRef<HTMLInputElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const captionId = useId();
  const editorId = useId();
  const initialDate = note.date.slice(0, 10);
  const initialContent = note.content ?? '';

  const form = useProgressNoteForm({
    editing: true,
    initialDate,
    initialContent,
    onSubmit: async ({ content, date, imageFile }) => {
      const selectedDate = getDateFieldSelectedDate(date);
      if (!selectedDate) return false;
      const changes: ProgressNoteChanges = {};
      if (content !== initialContent) changes.content = content;
      if (selectedDate.toString() !== initialDate) changes.date = selectedDate.toString();
      if (imageFile) changes.imageFile = imageFile;
      if (Object.keys(changes).length) await onSave(note.id, changes);
      draft.saved();
      allowLeave();
      onClose();
      return true;
    },
  });
  const { date, content, imageFile } = form;
  const [needsPhoto, setNeedsPhoto] = useState(false);
  const draftValues = useMemo<DraftValues>(() => {
    const values: DraftValues = {};
    if (content !== initialContent) values.content = content;
    if (date !== initialDate) values.date = date;
    if (imageFile || needsPhoto) values.photo = true;
    return values;
  }, [content, date, imageFile, initialContent, initialDate, needsPhoto]);

  const draft = useRecoverableDraft({
    kind: craft === 'kit' ? 'kit-progress-edit' : 'coloring-progress-edit',
    ownerAccountId,
    recordId: note.id,
    baseline: EMPTY_DRAFT,
    values: draftValues,
    validate: isDraft,
    onRestore: values => {
      form.handleContentChange(values.content ?? initialContent);
      form.handleDateChange(values.date ?? initialDate);
      setNeedsPhoto(Boolean(values.photo));
    },
    baselineUpdatedAt: note.updatedAt,
  });
  const busy = form.isSubmitting || form.isCompressing;
  const { allowLeave, confirmDiscard } = useDirtyFormGuard({
    isDirty: draft.dirty,
    isSaving: busy,
    onDiscard: draft.discardOnConfirmedLeave,
  });
  const close = () => confirmDiscard(onClose);
  const disabled = busy || draft.pending;
  const canSave =
    !disabled &&
    !form.isFormDisabled &&
    draft.dirty &&
    Boolean(getDateFieldSelectedDate(date)) &&
    (!needsPhoto || Boolean(imageFile));
  const Title = isPhone ? DrawerTitle : SheetTitle;
  const Description = isPhone ? DrawerDescription : SheetDescription;

  const fields = (
    <>
      <header className="flex shrink-0 items-center justify-between gap-4 px-5 py-3 sm:px-6">
        <Title className="text-lg font-semibold">Edit progress note</Title>
        <Description className="sr-only">Edit the date, note, or progress photo.</Description>
        <Button asChild variant="ghost" size="icon">
          <button
            ref={closeButton}
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            <X aria-hidden="true" />
          </button>
        </Button>
      </header>
      <form
        onSubmit={event => {
          event.preventDefault();
          if (canSave) void form.handleSubmit(event);
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pb-6 sm:px-6">
          {draft.recoverable && (
            <DraftRecoveryPanel
              changedOnServer={draft.recoverable.baselineUpdatedAt !== note.updatedAt}
              onRestore={draft.restore}
              onDiscard={draft.discard}
            />
          )}
          {draft.storageFailed && <DraftStorageError />}
          {needsPhoto && !imageFile && (
            <DraftPhotoReminder onContinue={() => setNeedsPhoto(false)} />
          )}
          <DateInput
            value={date}
            onChange={form.handleDateChange}
            disabled={disabled}
            error={form.errors.date}
          />
          <div className="space-y-2">
            <Label
              id={captionId}
              onClick={() => {
                if (!disabled) document.getElementById(editorId)?.focus();
              }}
            >
              Progress note
            </Label>
            <RichTextEditor
              id={editorId}
              ariaLabelledBy={captionId}
              value={content}
              onChange={form.handleContentChange}
              disabled={disabled}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">Photo</span>
              <PhotoSourceMenu
                inputRef={fileInput}
                disabled={disabled}
                googleCompression="progress"
                onGooglePhoto={form.previewPhoto}
              >
                <Button type="button" variant="ghost" disabled={disabled}>
                  {imageFile || note.imageUrl ? 'Change photo' : 'Add photo'}
                </Button>
              </PhotoSourceMenu>
            </div>

            <input
              ref={fileInput}
              type="file"
              data-photo-source=""
              accept="image/*"
              hidden
              disabled={disabled}
              onChange={event => {
                void form.handleImageChange(event);
                event.currentTarget.value = '';
              }}
            />
            {imageFile ? (
              <ImageUpload
                imageFile={imageFile}
                statusText={form.imageAnnouncement}
                onChange={form.handleImageChange}
                onClearImage={form.handleClearImage}
                onCropImage={form.handleOpenCropDialog}
                isCompressing={form.isCompressing}
                compressionProgress={form.compressionProgress}
                disabled={disabled}
                error={form.errors.image}
              />
            ) : note.imageUrl ? (
              <PrivateFileImage
                src={photoPreviewUrl(note.imageUrl)}
                alt="Current progress photo"
                className="bg-muted max-h-72 w-full rounded-lg object-contain"
              />
            ) : null}
            {form.isCompressing && <p role="status">Preparing photo…</p>}
          </div>
          {!imageFile && form.errors.image && (
            <div>
              <p role="alert" className="text-destructive-text text-sm">
                {form.errors.image}
              </p>
              <Button type="button" variant="ghost" onClick={form.handleClearImage}>
                Clear photo selection
              </Button>
            </div>
          )}
          {form.errors.form && (
            <p role="alert" className="text-destructive-text text-sm">
              {form.errors.form}
            </p>
          )}
        </div>
        <footer className="bg-background flex shrink-0 justify-end gap-2 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6">
          <Button type="button" variant="ghost" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" disabled={!canSave}>
            {form.isSubmitting ? 'Saving…' : 'Save'}
          </Button>
        </footer>
        <ProgressNoteCropDialog {...form} />
      </form>
    </>
  );
  const contentProps = {
    onOpenAutoFocus: (event: Event) => {
      event.preventDefault();
      closeButton.current?.focus();
    },
    onCloseAutoFocus: (event: Event) => {
      if (!returnFocus?.isConnected) return;
      event.preventDefault();
      returnFocus.focus();
    },
  };

  if (isPhone) {
    return (
      <Drawer
        open
        onOpenChange={open => {
          if (!open) close();
        }}
        dismissible={!draft.dirty && !busy}
        shouldScaleBackground={false}
        repositionInputs={false}
      >
        <DrawerContent {...contentProps} style={phoneStyle} className="mt-0">
          {fields}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Sheet
      open
      onOpenChange={open => {
        if (!open) close();
      }}
    >
      <SheetContent
        {...contentProps}
        side="right"
        className="flex w-full max-w-[30rem] flex-col gap-0 p-0 sm:max-w-[30rem]"
        showCloseButton={false}
      >
        {fields}
      </SheetContent>
    </Sheet>
  );
}
