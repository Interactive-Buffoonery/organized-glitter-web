import { useCallback, useRef, useState } from 'react';
import { ImagePlus, Loader2, Upload } from 'lucide-react';
import { GooglePhotosButton } from '@/components/image/GooglePhotosButton';
import { Button } from '@/components/ui/button';
import { ImageCropDialog } from '@/components/image/ImageCropDialog';
import { useProjectCoverAlbum } from '@/hooks/mutations/useProjectCoverAlbum';
import { useProjectImageCompression } from '@/hooks/useProjectImageCompression';
import { notifyError, notifySuccess } from '@/lib/notifications/notify';
import {
  CROP_OUTPUT_TYPE,
  IMAGE_ACCEPT_ATTRIBUTE,
  PROJECT_IMAGE_CROP_PRESETS,
  hasSupportedImageExtension,
  isSupportedImageMime,
  normalizeImageFile,
} from '@/utils/image/imagePolicy';
import type { ProjectType } from '@/types/project';

import { initialProjectImageState, transitionProjectImage } from './projectImageState';

interface ProjectCoverImageEditorProps {
  project: ProjectType;
  /** `album` adds a photo to the album without changing the cover. */
  mode?: 'cover' | 'album';
}

const ProjectCoverImageEditor = ({ project, mode = 'cover' }: ProjectCoverImageEditorProps) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isProcessingRef = useRef(false);
  const [imageState, setImageState] = useState(initialProjectImageState);
  const cropFile = imageState.crop.phase === 'open' ? imageState.crop.file : null;
  const isCropDialogOpen = imageState.crop.phase === 'open';
  const [isProcessing, setIsProcessing] = useState(false);
  const coverAlbum = useProjectCoverAlbum(project.id);
  const { compressImage } = useProjectImageCompression();

  const hasImage = Boolean(project.imageUrl);
  const isSubmitting = isProcessing || coverAlbum.isPending;
  const isAlbum = mode === 'album';
  const buttonLabel = isAlbum
    ? 'Add photo to album'
    : hasImage
      ? 'Replace cover image'
      : 'Add cover photo';

  const handleSelectFile = useCallback(() => {
    if (isSubmitting) return;
    fileInputRef.current?.click();
  }, [isSubmitting]);

  const handleFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const picked = input.files?.[0];
    input.value = '';
    if (!picked || isProcessingRef.current) return;

    if (!isSupportedImageMime(picked.type) && !hasSupportedImageExtension(picked.name)) {
      notifyError(
        'Unsupported image format',
        'Use JPG, PNG, GIF, WebP, or HEIC for the project cover.'
      );
      return;
    }

    setImageState(state =>
      transitionProjectImage(state, { type: 'open-crop', file: normalizeImageFile(picked) })
    );
  }, []);

  const submitImage = useCallback(
    async (file: File) => {
      if (isProcessingRef.current) return;
      isProcessingRef.current = true;
      setIsProcessing(true);

      try {
        const compressed = await compressImage(file);
        await coverAlbum.mutateAsync(
          isAlbum
            ? { type: 'add-photo', file: compressed }
            : { type: 'replace-cover', file: compressed }
        );
        notifySuccess(
          isAlbum
            ? 'Photo added to album'
            : hasImage
              ? 'Cover updated. The previous cover is in the album.'
              : 'Cover image updated'
        );
        setImageState(state => transitionProjectImage(state, { type: 'close-crop' }));
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Please try again.';
        notifyError(isAlbum ? 'Failed to add photo' : 'Failed to update cover image', message);
      } finally {
        isProcessingRef.current = false;
        setIsProcessing(false);
      }
    },
    [compressImage, coverAlbum, hasImage, isAlbum]
  );

  const handleCropComplete = useCallback(
    (file: File) => {
      void submitImage(file);
    },
    [submitImage]
  );

  const handleUseOriginal = useCallback(
    (file: File) => {
      void submitImage(file);
    },
    [submitImage]
  );

  return (
    <>
      {isAlbum ? (
        <button
          type="button"
          className="text-primary focus-visible:ring-ring flex min-h-11 items-center gap-1 text-sm font-medium focus-visible:ring-2 disabled:opacity-50"
          aria-label={buttonLabel}
          title={buttonLabel}
          disabled={isSubmitting}
          onClick={handleSelectFile}
        >
          {isSubmitting ? (
            <Loader2 className="size-5 animate-spin" />
          ) : (
            <ImagePlus className="size-5" />
          )}
          Add photo
        </button>
      ) : (
        <Button
          type="button"
          variant={hasImage ? 'glass' : 'default'}
          size={hasImage ? 'icon-sm' : 'default'}
          className={hasImage ? undefined : 'min-h-11'}
          aria-label={hasImage ? buttonLabel : undefined}
          title={hasImage ? buttonLabel : undefined}
          disabled={isSubmitting}
          onClick={handleSelectFile}
        >
          {isSubmitting && <Loader2 className="animate-spin" />}
          {hasImage ? !isSubmitting && <Upload /> : buttonLabel}
        </Button>
      )}

      {!isAlbum && (
        <GooglePhotosButton
          disabled={isSubmitting}
          onPhoto={file =>
            setImageState(state => transitionProjectImage(state, { type: 'open-crop', file }))
          }
        />
      )}
      <input
        ref={fileInputRef}
        type="file"
        data-photo-source=""
        accept={IMAGE_ACCEPT_ATTRIBUTE}
        className="sr-only"
        onChange={handleFileChange}
        disabled={isSubmitting}
        aria-hidden="true"
        tabIndex={-1}
      />

      <ImageCropDialog
        open={isCropDialogOpen}
        file={cropFile}
        title={isAlbum ? 'Crop album photo' : 'Crop project image'}
        aspect={4 / 3}
        outputWidth={1200}
        outputHeight={900}
        outputType={CROP_OUTPUT_TYPE}
        presets={PROJECT_IMAGE_CROP_PRESETS}
        defaultPresetId="rectangle-4-3"
        onOpenChange={open => {
          if (!open) setImageState(state => transitionProjectImage(state, { type: 'close-crop' }));
        }}
        onCropComplete={handleCropComplete}
        onUseOriginal={handleUseOriginal}
      />
    </>
  );
};

export default ProjectCoverImageEditor;
