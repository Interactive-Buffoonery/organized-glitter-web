import { PhotoSourceMenu } from '@/components/image/PhotoSourceMenu';
import { CalendarDays, Image as ImageIcon, ChevronDown } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useRecoverableDraft } from '@/hooks/drafts/useRecoverableDraft';
import { useAutomaticReloadBlocker } from '@/utils/pwa/automaticReload';
import type { NoteTargetRef } from '@/hooks/useAddNoteFlow';
import {
  DraftPhotoReminder,
  DraftRecoveryPanel,
  DraftStorageError,
} from '@/components/drafts/DraftRecoveryPanel';
import { useId, useMemo, useRef, useState } from 'react';

import { Textarea } from '@/components/ui/textarea';
import { DateField } from '@/components/ui/date-field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { formatDateInUserTimezone } from '@/utils/date/timezoneUtils';

import { Button } from '@/components/ui/button';
import RichTextEditor from '@/components/notes/RichTextEditor.lazy';
import { Label } from '@/components/ui/label';
import { useProgressNoteForm } from '@/hooks/useProgressNoteForm';
import { ProgressNoteCropDialog } from './ProgressNoteForm/ProgressNoteCropDialog';

import { DateInput } from './ProgressNoteForm/DateInput';
import { ImageUpload } from './ProgressNoteForm/ImageUpload';
import type { ProgressNoteFormProps } from './ProgressNoteForm/types';

type NewNoteProps = ProgressNoteFormProps & { target: NoteTargetRef };
type NewNoteDraft = { content: string; date: string; photo: boolean };

function isNewNoteDraft(value: unknown): value is NewNoteDraft {
  return (
    typeof value === 'object' &&
    value !== null &&
    'content' in value &&
    typeof value.content === 'string' &&
    'date' in value &&
    typeof value.date === 'string' &&
    'photo' in value &&
    typeof value.photo === 'boolean'
  );
}

function ProgressNoteForm(props: NewNoteProps) {
  const { user } = useAuth();
  const { kind, id } = props.target;
  const [saves, setSaves] = useState(0);
  return (
    <NoteEditor
      key={JSON.stringify([user?.id, kind, id, saves])}
      {...props}
      ownerAccountId={user?.id}
      onSuccess={() => {
        setSaves(count => count + 1);
        props.onSuccess?.();
      }}
    />
  );
}

const NoteEditor = ({
  target,
  ownerAccountId,
  onSubmit,
  onSuccess,
  disabled = false,
  variant = 'default',
  composerInputRef,
  openPhoto,
  initialDate,
}: NewNoteProps & { ownerAccountId?: string }) => {
  const {
    date,
    content,
    imageFile,
    imageAnnouncement,
    cropFile,
    isCropDialogOpen,
    errors,
    isSubmitting,
    isCompressing,
    compressionProgress,
    handleSubmit: submit,
    handleImageChange,
    handleDateChange,
    handleContentChange,
    handleClearImage,
    previewPhoto,
    handleOpenCropDialog,
    handleCropComplete,
    handleUseOriginalImage,
    handleCropDialogClosed,
    setIsCropDialogOpen,
    isFormDisabled: submitDisabled,
    areInputsDisabled: inputsDisabled,
  } = useProgressNoteForm({
    onSubmit,
    onSuccess: () => {
      draft.saved();
      onSuccess?.();
    },
    disabled,
    initialDate,
  });

  const [baseline] = useState(() => ({ content: '', date, photo: false }));
  const [needsPhoto, setNeedsPhoto] = useState(false);
  const values = useMemo(
    () => ({ content, date, photo: Boolean(imageFile || needsPhoto) }),
    [content, date, imageFile, needsPhoto]
  );
  const draft = useRecoverableDraft({
    kind: target.kind === 'diamond-project' ? 'kit-progress-new' : 'coloring-progress-new',
    ownerAccountId,
    recordId: target.id,
    baseline,
    values,
    validate: isNewNoteDraft,
    onRestore: saved => {
      handleContentChange(saved.content);
      handleDateChange(saved.date);
      setNeedsPhoto(saved.photo);
    },
  });
  useAutomaticReloadBlocker(isSubmitting || isCompressing || isCropDialogOpen);
  const areInputsDisabled = inputsDisabled || draft.pending;
  const missingPhoto = needsPhoto && !imageFile;
  const isFormDisabled = submitDisabled || draft.pending || missingPhoto;
  const handleSubmit = (event: React.FormEvent) => {
    if (isFormDisabled) return event.preventDefault();
    return submit(event);
  };
  const recovery = (
    <>
      {draft.recoverable && (
        <DraftRecoveryPanel onRestore={draft.restore} onDiscard={draft.discard} />
      )}
      {draft.storageFailed && <DraftStorageError />}
      {missingPhoto && <DraftPhotoReminder onContinue={() => setNeedsPhoto(false)} />}
    </>
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const timezone = useUserTimezone();
  const today = formatDateInUserTimezone(new Date(), timezone, 'yyyy-MM-dd');
  const captionEditorId = useId();
  const captionErrorId = `${captionEditorId}-error`;
  const isDialogSheet = variant === 'dialog-sheet';

  const cropDialog = (
    <ProgressNoteCropDialog
      isCropDialogOpen={isCropDialogOpen}
      cropFile={cropFile}
      setIsCropDialogOpen={setIsCropDialogOpen}
      handleCropComplete={handleCropComplete}
      handleUseOriginalImage={handleUseOriginalImage}
      handleCropDialogClosed={handleCropDialogClosed}
    />
  );

  const formFields = (
    <>
      {recovery}
      <DateInput
        value={date}
        onChange={handleDateChange}
        disabled={areInputsDisabled}
        error={errors.date}
      />

      <ImageUpload
        openPhoto={openPhoto}
        imageFile={imageFile}
        statusText={imageAnnouncement}
        onChange={handleImageChange}
        onGooglePhoto={previewPhoto}
        onClearImage={handleClearImage}
        isCompressing={isCompressing}
        compressionProgress={compressionProgress}
        disabled={areInputsDisabled}
        error={errors.image}
        onCropImage={handleOpenCropDialog}
      />

      {cropDialog}

      <div className="space-y-2">
        <Label htmlFor={captionEditorId}>Caption (optional)</Label>
        <RichTextEditor
          id={captionEditorId}
          value={content}
          onChange={handleContentChange}
          disabled={areInputsDisabled}
          placeholder="Add a caption for your progress picture..."
          ariaInvalid={Boolean(errors.content)}
          ariaDescribedBy={errors.content ? captionErrorId : undefined}
        />
        {errors.content && (
          <p id={captionErrorId} role="alert" className="text-destructive-text mt-1 text-sm">
            {errors.content}
          </p>
        )}
      </div>

      {errors.form && (
        <p role="alert" className="text-destructive-text text-sm font-medium">
          {errors.form}
        </p>
      )}
    </>
  );

  const submitButton = (
    <Button
      type="submit"
      variant="glass"
      disabled={isFormDisabled}
      className={isDialogSheet ? 'w-full' : undefined}
    >
      {isCompressing ? 'Compressing image...' : isSubmitting ? 'Adding...' : 'Add note'}
    </Button>
  );

  const isColoringComposer = variant === 'coloring-composer';
  if (variant === 'composer' || isColoringComposer) {
    return (
      <form
        aria-label="Add a progress note"
        onSubmit={handleSubmit}
        className="border-border/60 bg-card rounded-xl border p-3"
      >
        {recovery}
        {cropDialog}
        <Textarea
          ref={composerInputRef}
          value={content}
          onChange={event => handleContentChange(event.target.value)}
          disabled={areInputsDisabled}
          placeholder="Add a progress note"
          aria-label={isColoringComposer ? 'Progress note' : 'Add a progress note'}
          className="min-h-20 resize-y border-0 bg-transparent p-1 shadow-none"
        />
        {imageFile && (
          <ImageUpload
            imageFile={imageFile}
            statusText={imageAnnouncement}
            onChange={handleImageChange}
            onGooglePhoto={previewPhoto}
            onClearImage={handleClearImage}
            onCropImage={handleOpenCropDialog}
            isCompressing={isCompressing}
            compressionProgress={compressionProgress}
            disabled={areInputsDisabled}
            error={errors.image}
          />
        )}
        <input
          ref={fileInputRef}
          type="file"
          data-photo-source=""
          accept="image/*"
          hidden
          onChange={handleImageChange}
          disabled={areInputsDisabled}
        />
        <div className="border-border/60 mt-3 flex flex-wrap items-center gap-2 border-t pt-2">
          <PhotoSourceMenu
            directPhoto={isColoringComposer}
            inputRef={fileInputRef}
            disabled={areInputsDisabled}
            googleCompression="progress"
            onGooglePhoto={previewPhoto}
          >
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground min-h-11 px-2"
              disabled={areInputsDisabled}
            >
              <ImageIcon className="size-4" /> Photo <ChevronDown className="size-3" />
            </Button>
          </PhotoSourceMenu>

          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="text-muted-foreground min-h-11 px-2"
                disabled={areInputsDisabled}
              >
                <span className="sr-only">Choose progress date: </span>
                <CalendarDays className="size-4" />
                {date === today ? 'Today' : date}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72">
              <DateField
                aria-label="Progress date"
                value={date}
                onChange={handleDateChange}
                calendarLabel="progress date"
                calendarPlacement="inline"
                disabled={areInputsDisabled}
              />
            </PopoverContent>
          </Popover>
          <Button
            type="submit"
            className="ml-auto min-h-11"
            disabled={isFormDisabled || (isColoringComposer && !content.trim() && !imageFile)}
          >
            {isCompressing ? 'Preparing photo...' : isSubmitting ? 'Saving...' : 'Save'}
          </Button>
        </div>
        {[errors.date, errors.image, errors.content, errors.form].filter(Boolean).map(error => (
          <p key={error} role="alert" className="text-destructive-text mt-2 text-sm">
            {error}
          </p>
        ))}
      </form>
    );
  }

  if (isDialogSheet) {
    return (
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pt-4 pb-6">{formFields}</div>
        <div className="bg-card shrink-0 border-t px-6 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {submitButton}
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {formFields}
      <div>{submitButton}</div>
    </form>
  );
};

export default ProgressNoteForm;
