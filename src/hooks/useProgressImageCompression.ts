import { notify } from '@/lib/notifications';
import { useState } from 'react';
import { compressUserImage } from '@/utils/image/sharedImageCompression';

import { logger } from '@/utils/logger';

interface CompressionProgress {
  percentage: number;
  status: string;
  currentStep: string;
}

/**
 * Skips files at or below 3MiB, then uses the shared 5MiB target and 2048px bound.
 * useProgressNoteForm validates and normalizes selections before calling this hook.
 * Preserves the interactive original-file fallback on failure; PocketBase still
 * enforces its 10MiB image field limit when saving a progress note.
 */
export const useProgressImageCompression = () => {
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionProgress, setCompressionProgress] = useState<CompressionProgress | null>(null);

  const compressImage = async (file: File): Promise<File> => {
    const maxSize = 50 * 1024 * 1024; // 50MB
    const compressionThreshold = 3 * 1024 * 1024; // 3MB

    if (file.size > maxSize) {
      const fileSizeMB = Math.round((file.size / (1024 * 1024)) * 100) / 100;
      notify({
        kind: 'error',
        title: 'File too large',
        description: `Image is ${fileSizeMB}MB, which exceeds the 50MB limit for progress note images. Please use a smaller image.`,
      });
      throw new Error(`File too large: ${fileSizeMB}MB exceeds 50MB limit`);
    }

    if (file.size <= compressionThreshold) {
      return file;
    }

    try {
      setIsCompressing(true);

      const compressedFile = await compressUserImage(file, (progress: number) => {
        setCompressionProgress({
          percentage: progress,
          status: progress < 100 ? 'Compressing...' : 'Complete',
          currentStep:
            progress < 50
              ? 'Analyzing image...'
              : progress < 90
                ? 'Compressing...'
                : 'Finalizing...',
        });
      });

      return compressedFile;
    } catch (error) {
      logger.error('Compression failed:', error);

      notify({
        kind: 'error',
        title: 'Compression failed',
        description: 'Unable to compress image. Using original file.',
      });

      return file;
    } finally {
      setIsCompressing(false);
      setCompressionProgress(null);
    }
  };

  const resetCompressionState = () => {
    setIsCompressing(false);
    setCompressionProgress(null);
  };

  return {
    compressImage,
    isCompressing,
    compressionProgress,
    resetCompressionState,
  };
};
