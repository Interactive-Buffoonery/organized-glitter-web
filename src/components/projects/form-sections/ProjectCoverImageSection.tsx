import type { ChangeEvent } from 'react';
import { GooglePhotosButton } from '@/components/image/GooglePhotosButton';
import { ImageCropDialog } from '@/components/image/ImageCropDialog';
import { PROJECT_IMAGE_CROP_PRESETS } from '@/utils/image/imagePolicy';
import { ProjectImageDropzone } from './ProjectImageDropzone';
import { Section } from './ProjectFormSectionPrimitives';

interface ProjectCoverImageSectionProps {
  imageUrl: string;
  isUploading: boolean;
  cropDisabled?: boolean;
  uploadError?: string | null;
  selectedFileName?: string;
  cropFile: File | null;
  isCropDialogOpen: boolean;
  onPhoto: (file: File) => void;
  onImageChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onImageRemove: (event: React.MouseEvent<HTMLElement>) => void;
  onCropImage: () => void;
  onCropDialogClose: () => void;
  onCropComplete: (file: File) => void;
  onUseOriginalImage?: (file: File) => void;
}

export const ProjectCoverImageSection = ({
  imageUrl,
  isUploading,
  cropDisabled,
  uploadError,
  selectedFileName,
  cropFile,
  isCropDialogOpen,
  onPhoto,
  onImageChange,
  onImageRemove,
  onCropImage,
  onCropDialogClose,
  onCropComplete,
  onUseOriginalImage,
}: ProjectCoverImageSectionProps) => (
  <Section label="Cover" flush="lg">
    <ProjectImageDropzone
      imageUrl={imageUrl}
      isUploading={isUploading}
      cropDisabled={cropDisabled}
      uploadError={uploadError}
      selectedFileName={selectedFileName}
      onImageChange={onImageChange}
      onImageRemove={onImageRemove}
      onCropImage={onCropImage}
    />

    <GooglePhotosButton disabled={isUploading || cropDisabled} onPhoto={onPhoto} />
    <ImageCropDialog
      open={isCropDialogOpen}
      file={cropFile}
      title="Crop project image"
      aspect={4 / 3}
      outputWidth={1200}
      outputHeight={900}
      presets={PROJECT_IMAGE_CROP_PRESETS}
      defaultPresetId="rectangle-4-3"
      onOpenChange={open => {
        if (!open) onCropDialogClose();
      }}
      onCropComplete={onCropComplete}
      onUseOriginal={onUseOriginalImage}
    />
  </Section>
);
