import { notify } from '@/lib/notifications';
import { useRef, useState } from 'react';
import { captureSessionIdentity } from '@/services/auth/sessionIdentity';
import { reportPhotoPreparationFailure } from '@/services/photoPreparationAnalytics';
import { compressUserImage } from '@/utils/image/sharedImageCompression';

import { logger } from '@/utils/logger';

interface CompressionProgress {
  percentage: number;
  status: string;
  currentStep: string;
}

/**
 * Skips files at or below 5MiB, then uses the shared 5MiB target and 2048px bound.
 * Callers validate and normalize selections before compression (useImageUpload,
 * ProjectCoverImageEditor). Keeps their interactive fallback policy separate from imports.
 * Ignores progress updates from superseded compressions.
 */
export const useProjectImageCompression = () => {
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionProgress, setCompressionProgress] = useState<CompressionProgress | null>(null);
  const compressionVersionRef = useRef(0);

  const compressImage = async (file: File): Promise<File> => {
    const compressionVersion = ++compressionVersionRef.current;
    const isCurrentCompression = () => compressionVersion === compressionVersionRef.current;
    const maxSize = 50 * 1024 * 1024; // 50MB
    const compressionThreshold = 5 * 1024 * 1024; // 5MB - compress anything larger

    if (file.size > maxSize) {
      setIsCompressing(false);
      setCompressionProgress(null);
      const fileSizeMB = Math.round((file.size / (1024 * 1024)) * 100) / 100;
      notify({
        kind: 'error',
        title: 'File too large',
        description: `Image is ${fileSizeMB}MB, which exceeds the 50MB limit for project images. Please use a smaller image.`,
      });
      throw new Error(`File too large: ${fileSizeMB}MB exceeds 50MB limit`);
    }

    if (file.size <= compressionThreshold) {
      setIsCompressing(false);
      setCompressionProgress(null);
      logger.log(
        `[useProjectImageCompression] File size (${(file.size / (1024 * 1024)).toFixed(2)}MB) is under threshold, using original`
      );
      return file;
    }

    const session = captureSessionIdentity();
    try {
      setIsCompressing(true);
      logger.log(`[useProjectImageCompression] Starting compression for ${file.name}`);

      const compressedFile = await compressUserImage(file, (progress: number) => {
        if (!isCurrentCompression()) return;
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

      const originalSizeMB = Math.round((file.size / (1024 * 1024)) * 100) / 100;
      const compressedSizeMB = Math.round((compressedFile.size / (1024 * 1024)) * 100) / 100;
      const compressionRatio = Math.round((1 - compressedFile.size / file.size) * 100);

      logger.log(`[useProjectImageCompression] Compression successful:`, {
        original: `${originalSizeMB}MB`,
        compressed: `${compressedSizeMB}MB`,
        ratio: `${compressionRatio}%`,
      });

      if (isCurrentCompression()) {
        notify({
          kind: 'info',
          title: 'Image uploaded',
        });
      }

      return compressedFile;
    } catch (error) {
      logger.error('[useProjectImageCompression] Compression failed:', error);

      if (isCurrentCompression()) {
        notify({
          kind: 'error',
          title: 'Compression failed',
          description: 'Unable to optimize image. Using original file.',
        });
      }

      // Preserve the interactive 6MiB fallback, below PocketBase
      // projects.image maxSize of 10MiB (collections.schema.json).
      // This client cutoff is not the backend limit.
      if (file.size <= 6 * 1024 * 1024) {
        logger.log('[useProjectImageCompression] Using original file as fallback (under 6MB)');
        return file;
      }

      if (isCurrentCompression()) reportPhotoPreparationFailure(session, 'project_image', false);
      throw new Error(
        `Image compression failed and file is too large (${(file.size / (1024 * 1024)).toFixed(2)}MB). Please use a smaller image.`
      );
    } finally {
      if (isCurrentCompression()) {
        setIsCompressing(false);
        setCompressionProgress(null);
      }
    }
  };

  const resetCompressionState = () => {
    compressionVersionRef.current += 1;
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
