import { useState, useCallback, useRef } from 'react';
import { useProgressImageCompression } from './useProgressImageCompression';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { getCurrentDateInUserTimezone } from '@/utils/date/timezoneUtils';
import { logger } from '@/utils/logger';
import {
  ProgressNoteFormProps as UseProgressNoteFormProps,
  ProgressNoteFormErrors,
} from '@/components/projects/ProgressNoteForm/types';
import { PROGRESS_NOTE_MAX_FILE_SIZE } from '@/components/projects/ProgressNoteForm/constants';
import {
  hasSupportedImageExtension,
  isSupportedImageMime,
  normalizeImageFile,
} from '@/utils/image/imagePolicy';
import type { MarkdownString } from '@/types/markdown';

interface SubmitProgressNoteData {
  date: string;
  content: MarkdownString;
  imageFile?: File;
  submissionId: string;
}

const createSubmissionId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(15)), byte => (byte % 36).toString(36)).join('');

/**
 * Custom hook to manage the state, validation, and submission logic for the progress note form.
 * It integrates tracking and image compression functionalities.
 *
 * @param {UseProgressNoteFormProps} props - Props for the hook, including onSubmit, onSuccess, and disabled state.
 * @returns An object containing form state, handlers, validation status, and utility functions.
 */
export const useProgressNoteForm = ({
  onSubmit,
  onSuccess,
  disabled = false,
  initialDate,
  initialContent = '',
  editing = false,
}: UseProgressNoteFormProps) => {
  const userTimezone = useUserTimezone();
  const [date, setDate] = useState<string>(
    () => initialDate ?? getCurrentDateInUserTimezone(userTimezone)
  );
  const [content, setContent] = useState(initialContent);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageAnnouncement, setImageAnnouncement] = useState<string | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [isCropDialogOpen, setIsCropDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<ProgressNoteFormErrors>({});

  const { compressImage, isCompressing, compressionProgress, resetCompressionState } =
    useProgressImageCompression();

  const lastAttempt = useRef<SubmitProgressNoteData | null>(null);

  const resetForm = useCallback(() => {
    lastAttempt.current = null;
    setContent(initialContent);
    setImageFile(null);
    setImageAnnouncement(null);
    setCropFile(null);
    setIsCropDialogOpen(false);
    setDate(initialDate ?? getCurrentDateInUserTimezone(userTimezone));
    setErrors({});
    resetCompressionState();
  }, [initialContent, initialDate, resetCompressionState, userTimezone]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      const currentValidationErrors: ProgressNoteFormErrors = {};
      if (!date) {
        currentValidationErrors.date = 'Date is required';
      }
      if (errors.image) {
        // Preserve existing image error from handleImageChange
        currentValidationErrors.image = errors.image;
      }

      if (Object.keys(currentValidationErrors).length > 0) {
        setErrors(currentValidationErrors);

        return;
      }
      // If we pass this point, field-specific validations are okay, clear them but preserve form error if any
      setErrors(prevErrors => ({ form: prevErrors.form }));

      setIsSubmitting(true);
      try {
        const note = {
          date: date,
          content: editing ? content : content.trim(),
          imageFile: imageFile || undefined,
        };
        // A failed save may have reached the server, so an unchanged retry keeps its id.
        const previous = lastAttempt.current;
        const isRetry =
          previous?.date === note.date &&
          previous.content === note.content &&
          previous.imageFile === note.imageFile;
        const noteDataToSubmit: SubmitProgressNoteData = {
          ...note,
          submissionId: isRetry ? previous.submissionId : createSubmissionId(),
        };
        lastAttempt.current = noteDataToSubmit;

        const saved = await onSubmit(noteDataToSubmit);
        if (!saved) {
          setErrors({
            form: editing
              ? 'Could not save the progress note. Please try again.'
              : 'Could not add the progress note. Please try again.',
          });
          return;
        }
        resetForm();
        if (onSuccess) {
          onSuccess();
        }
      } catch (error) {
        logger.error('Error submitting progress note:', error);
        const errorMessage =
          error instanceof Error ? error.message : 'An unexpected error occurred.';
        setErrors({ form: errorMessage });
      } finally {
        setIsSubmitting(false);
      }
    },
    [date, content, editing, imageFile, onSubmit, onSuccess, resetForm, errors.image]
  );

  const handleImageChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFile = e.target.files?.[0] || null;
      setImageAnnouncement(null);

      if (!selectedFile) {
        setImageFile(null);
        setErrors((prev: ProgressNoteFormErrors) => ({
          ...prev,
          image: undefined,
          form: undefined,
        }));
        return;
      }

      if (
        !isSupportedImageMime(selectedFile.type) &&
        !hasSupportedImageExtension(selectedFile.name)
      ) {
        setErrors((prev: ProgressNoteFormErrors) => ({
          ...prev,
          image: `Invalid file type "${selectedFile.type || 'unknown'}". Please select a JPG, PNG, GIF, WebP, or HEIC image.`,
          form: undefined,
        }));
        setImageFile(null);
        return;
      }

      if (selectedFile.size > PROGRESS_NOTE_MAX_FILE_SIZE) {
        const fileSizeMB = Math.round((selectedFile.size / (1024 * 1024)) * 100) / 100;
        setErrors((prev: ProgressNoteFormErrors) => ({
          ...prev,
          image: `Image is ${fileSizeMB}MB, exceeds 50MB limit.`,
          form: undefined,
        }));
        setImageFile(null);
        return;
      }

      try {
        const normalizedFile = normalizeImageFile(selectedFile);
        const processedFile = await compressImage(normalizedFile);
        setImageFile(processedFile);
        setCropFile(processedFile);
        setIsCropDialogOpen(true);
        setErrors((prev: ProgressNoteFormErrors) => ({
          ...prev,
          image: undefined,
          form: undefined,
        }));
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Image processing failed.';
        setErrors((prev: ProgressNoteFormErrors) => ({
          ...prev,
          image: errorMessage,
          form: undefined,
        }));
        if (error instanceof Error && error.message.includes('exceeds 50MB limit')) {
          setImageFile(null);
        }
      }
    },
    [compressImage]
  );

  const handleDateChange = useCallback(
    (newDate: string) => {
      setDate(newDate);
      if (errors.date || errors.form) {
        setErrors((prev: ProgressNoteFormErrors) => ({
          ...prev,
          date: undefined,
          form: undefined,
        }));
      }
    },
    [errors.date, errors.form]
  );

  const handleContentChange = useCallback(
    (newContent: MarkdownString) => {
      setContent(newContent);
      if (errors.content || errors.form) {
        setErrors((prev: ProgressNoteFormErrors) => ({
          ...prev,
          content: undefined,
          form: undefined,
        }));
      }
    },
    [errors.content, errors.form]
  );

  const handleClearImage = useCallback(() => {
    setImageFile(null);
    setImageAnnouncement(null);
    setCropFile(null);
    setIsCropDialogOpen(false);
    setErrors((prev: ProgressNoteFormErrors) => ({ ...prev, image: undefined, form: undefined }));
  }, []);

  const previewPhoto = useCallback((file: File) => {
    setImageAnnouncement(null);
    setCropFile(file);
    setIsCropDialogOpen(true);
  }, []);

  const handleOpenCropDialog = useCallback(() => {
    if (imageFile) previewPhoto(imageFile);
  }, [imageFile, previewPhoto]);

  const handleCropComplete = useCallback((file: File) => {
    setImageFile(file);
    setCropFile(file);
    setErrors((prev: ProgressNoteFormErrors) => ({
      ...prev,
      image: undefined,
      form: undefined,
    }));
  }, []);

  const handleUseOriginalImage = useCallback((file: File) => {
    setImageFile(file);
    setCropFile(file);
    setErrors((prev: ProgressNoteFormErrors) => ({
      ...prev,
      image: undefined,
      form: undefined,
    }));
  }, []);

  const handleCropDialogClosed = useCallback(() => {
    setImageAnnouncement(imageFile ? `Photo selected: ${imageFile.name}` : null);
  }, [imageFile]);

  // Updated isFormValid to reflect that content is optional
  const isFormValid = Boolean(date && !errors.date && !errors.image);
  // Renamed original isFormDisabled to shouldDisableSubmit for clarity
  const shouldDisableSubmit = disabled || isSubmitting || isCompressing || !isFormValid;
  // New state for disabling inputs specifically
  const areInputsDisabled = disabled || isSubmitting || isCompressing;

  return {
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
    isFormDisabled: shouldDisableSubmit, // Keep isFormDisabled for the submit button, maps to shouldDisableSubmit
    areInputsDisabled, // Add this for input fields
    resetForm,
  };
};
