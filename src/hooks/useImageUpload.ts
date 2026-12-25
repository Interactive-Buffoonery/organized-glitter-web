import { notify } from '@/lib/notifications';
import { useState, useCallback, useEffect, useRef } from 'react';

import { useProjectImageCompression } from '@/hooks/useProjectImageCompression';
import { logger } from '@/utils/logger';
import { PROJECT_IMAGE_MAX_FILE_SIZE } from '@/components/projects/ProgressNoteForm/constants';
import {
  hasSupportedImageExtension,
  isSupportedImageMime,
  normalizeImageFile,
} from '@/utils/image/imagePolicy';

export interface ImageUploadState {
  file: File | null;
  preview: string | null;
  uploading: boolean;
  error: string | null;
  processedFile: File | null; // Store processed file for upload
}

export const useImageUpload = () => {
  const [state, setState] = useState<ImageUploadState>({
    file: null,
    preview: null,
    uploading: false,
    error: null,
    processedFile: null,
  });
  const { compressImage } = useProjectImageCompression();
  const previewUrlRef = useRef<string | null>(null);
  const selectionVersionRef = useRef(0);
  const inputResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const replacePreviewUrl = useCallback((nextPreview: string | null) => {
    const previousPreview = previewUrlRef.current;
    if (previousPreview?.startsWith('blob:') && previousPreview !== nextPreview) {
      URL.revokeObjectURL(previousPreview);
    }
    previewUrlRef.current = nextPreview;
  }, []);

  const cancelPendingInputReset = useCallback(() => {
    if (!inputResetTimerRef.current) return;
    clearTimeout(inputResetTimerRef.current);
    inputResetTimerRef.current = null;
  }, []);

  const scheduleInputReset = useCallback(
    (input: HTMLInputElement) => {
      cancelPendingInputReset();
      inputResetTimerRef.current = setTimeout(() => {
        input.value = '';
        inputResetTimerRef.current = null;
      }, 100);
    },
    [cancelPendingInputReset]
  );

  useEffect(
    () => () => {
      selectionVersionRef.current += 1;
      cancelPendingInputReset();
      replacePreviewUrl(null);
    },
    [cancelPendingInputReset, replacePreviewUrl]
  );

  const handleImageChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>): Promise<File | null> => {
      // Clear input value after handling to ensure onChange fires even if same file is selected
      const input = event.target;
      cancelPendingInputReset();
      const file = input.files?.[0];
      const selectionVersion = ++selectionVersionRef.current;
      let returnFile: File | null = null;

      if (file) {
        logger.log('File selected:', { name: file.name, type: file.type, size: file.size });

        setState(prev => ({ ...prev, error: null }));

        if (
          !isSupportedImageMime(file.type.toLowerCase()) &&
          !hasSupportedImageExtension(file.name)
        ) {
          logger.error('Invalid file type:', file.type);
          const errorMsg = `Invalid file type "${file.type || 'unknown'}". Please select a JPG, PNG, GIF, WebP, or HEIC image.`;
          replacePreviewUrl(null);
          setState(prev => ({
            ...prev,
            error: errorMsg,
            file: null,
            preview: null,
            processedFile: null,
          }));

          notify({ kind: 'error', title: 'Invalid file type', description: errorMsg });

          // Reset input so the same file can be selected again
          scheduleInputReset(input);

          return null;
        }

        if (file.size > PROJECT_IMAGE_MAX_FILE_SIZE) {
          const maxSizeMB = Math.round(PROJECT_IMAGE_MAX_FILE_SIZE / (1024 * 1024));
          const fileSizeMB = Math.round((file.size / (1024 * 1024)) * 100) / 100; // Round to 2 decimal places
          logger.error('File too large:', file.size, 'bytes (', fileSizeMB, 'MB)');
          const errorMsg = `File size is ${fileSizeMB}MB, which exceeds the ${maxSizeMB}MB upload limit for project images.`;
          replacePreviewUrl(null);
          setState(prev => ({
            ...prev,
            error: errorMsg,
            file: null,
            preview: null,
            processedFile: null,
          }));

          notify({ kind: 'error', title: 'File too large', description: errorMsg });

          // Reset input so the same file can be selected again
          scheduleInputReset(input);

          return null;
        }

        const processedFile = normalizeImageFile(file);
        if (processedFile.name !== file.name || processedFile.type !== file.type) {
          logger.log('Normalized image file:', {
            originalName: file.name,
            normalizedName: processedFile.name,
            originalType: file.type || '(empty)',
            normalizedType: processedFile.type || '(empty)',
          });
        }

        logger.log('[useImageUpload] Project image selected, checking if compression needed');

        const preview = URL.createObjectURL(file);
        replacePreviewUrl(preview);
        setState(prev => ({
          ...prev,
          file,
          preview,
          processedFile,
          error: null,
        }));

        if (file.size > 5 * 1024 * 1024) {
          logger.log('[useImageUpload] File size over 5MB, compressing...');

          try {
            const compressedFile = await compressImage(processedFile);
            if (selectionVersion !== selectionVersionRef.current) return null;
            logger.log('[useImageUpload] Compression completed, updating processed file');

            // Create new file with sanitized name if needed
            const finalFile =
              processedFile.name !== file.name
                ? new File([compressedFile], processedFile.name, {
                    type: compressedFile.type,
                    lastModified: compressedFile.lastModified,
                  })
                : compressedFile;

            setState(prev => ({
              ...prev,
              processedFile: finalFile,
            }));

            returnFile = finalFile;
          } catch (compressionError) {
            if (selectionVersion !== selectionVersionRef.current) return null;
            logger.error('[useImageUpload] Compression failed:', compressionError);

            setState(prev => ({
              ...prev,
              error:
                compressionError instanceof Error ? compressionError.message : 'Compression failed',
            }));

            notify({
              kind: 'error',
              title: 'Image compression failed',
              description: 'Unable to optimize image. Please try a smaller file.',
            });

            return null;
          }
        } else {
          logger.log('[useImageUpload] File size under 5MB, no compression needed');
          returnFile = processedFile;
        }
      } else {
        logger.log('No file selected from input');
      }

      // Reset input so the same file can be selected again
      scheduleInputReset(input);
      return returnFile;
    },
    [cancelPendingInputReset, compressImage, replacePreviewUrl, scheduleInputReset]
  ); // Updated dependencies

  const handleImageRemove = useCallback(() => {
    selectionVersionRef.current += 1;
    replacePreviewUrl(null);
    setState(prev => ({
      ...prev,
      file: null,
      preview: null,
      processedFile: null,
      error: null,
    }));
  }, [replacePreviewUrl]);

  const applyProcessedImage = useCallback(
    (file: File) => {
      selectionVersionRef.current += 1;
      const preview = URL.createObjectURL(file);
      replacePreviewUrl(preview);

      setState(prev => ({
        ...prev,
        file,
        preview,
        processedFile: file,
        error: null,
      }));
    },
    [replacePreviewUrl]
  );

  return {
    ...state,
    handleImageChange,
    handleImageRemove,
    applyProcessedImage,
  };
};
