import { useId, useRef } from 'react';
import { Camera, CalendarDays, Image as ImageIcon, ChevronDown } from 'lucide-react';

import { GooglePhotosButton } from '@/components/image/GooglePhotosButton';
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

const ProgressNoteForm = ({
  onSubmit,
  onSuccess,
  disabled = false,
  variant = 'default',
  composerInputRef,
  initialDate,
}: ProgressNoteFormProps) => {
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
    handleSubmit,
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
    isFormDisabled,
    areInputsDisabled,
  } = useProgressNoteForm({ onSubmit, onSuccess, disabled, initialDate });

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

  const googlePhotos = (
    <GooglePhotosButton progressNote disabled={areInputsDisabled} onPhoto={previewPhoto} />
  );

  const formFields = (
    <>
      <DateInput
        value={date}
        onChange={handleDateChange}
        disabled={areInputsDisabled}
        error={errors.date}
      />

      <ImageUpload
        imageFile={imageFile}
        statusText={imageAnnouncement}
        onChange={handleImageChange}
        onClearImage={handleClearImage}
        isCompressing={isCompressing}
        compressionProgress={compressionProgress}
        disabled={areInputsDisabled}
        error={errors.image}
        onCropImage={handleOpenCropDialog}
      />

      {googlePhotos}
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
      {isCompressing ? 'Compressing Image...' : isSubmitting ? 'Adding...' : 'Add Note'}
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
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground min-h-11 px-2"
            disabled={areInputsDisabled}
            onClick={() => {
              if (!fileInputRef.current) return;
              fileInputRef.current.value = '';
              fileInputRef.current.click();
            }}
          >
            {window.organizedGlitter?.desktop ? (
              <ImageIcon className="size-4" />
            ) : (
              <Camera className="size-4" />
            )}
            Photo
            {window.organizedGlitter?.desktop && <ChevronDown className="size-3" />}
          </Button>
          {googlePhotos}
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
