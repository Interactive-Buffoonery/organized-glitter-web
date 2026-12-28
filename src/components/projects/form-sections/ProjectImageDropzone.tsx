import { prefersPhotoSourceList } from '@/utils/ui/deviceDetection';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import React from 'react';
import { PhotoSourceMenu } from '@/components/image/PhotoSourceMenu';
import { Button } from '@/components/ui/button';
import { Scissors, X, RefreshCw } from 'lucide-react';
import { CoverDropzone } from '@/components/image/CoverDropzone';
import { dispatchSyntheticChange } from './dispatchSyntheticChange';

interface ProjectImageDropzoneProps {
  imageUrl?: string;
  onPhoto: (file: File) => void;
  isUploading: boolean;
  cropDisabled?: boolean;
  uploadError?: string | null;
  selectedFileName?: string;
  onImageChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onImageRemove: (event: React.MouseEvent<HTMLElement>) => void;
  onCropImage?: () => void;
}

export const ProjectImageDropzone: React.FC<ProjectImageDropzoneProps> = ({
  imageUrl,
  onPhoto,
  isUploading,
  cropDisabled,
  uploadError,
  selectedFileName,
  onImageChange,
  onImageRemove,
  onCropImage,
}) => {
  const mobile = prefersPhotoSourceList();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const handleFile = (file: File) => dispatchSyntheticChange(file, onImageChange);

  const handleDropReplace = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && !isUploading) handleFile(file);
  };

  const replaceImage = (
    <PhotoSourceMenu
      sourceList={mobile ? {} : undefined}
      googleCompression="cover"
      inputRef={inputRef}
      disabled={isUploading || cropDisabled}
      onGooglePhoto={onPhoto}
    >
      <Button
        type="button"
        variant="glass"
        size="icon-sm"
        disabled={isUploading || cropDisabled}
        aria-label="Replace image"
        className="relative size-11 overflow-hidden"
      >
        <RefreshCw />
      </Button>
    </PhotoSourceMenu>
  );
  return (
    <div className="space-y-3">
      {imageUrl ? (
        <div
          className="bg-muted/40 relative aspect-[4/3] w-full overflow-hidden rounded-xl shadow-lg ring-1 ring-black/5 dark:ring-white/10"
          onDragOver={e => e.preventDefault()}
          onDrop={handleDropReplace}
        >
          <PrivateFileImage
            src={imageUrl}
            fallbackSrc="https://placehold.co/1200x900/f1f5f9/64748b?text=Error"
            alt="Project preview"
            className="size-full object-cover"
          />

          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/35 via-black/10 to-transparent"
          />

          <div className="absolute top-3 right-3 flex gap-2">
            {!mobile && replaceImage}
            {onCropImage && (
              <Button
                type="button"
                variant="glass"
                size="icon-sm"
                disabled={isUploading || cropDisabled}
                onClick={onCropImage}
                aria-label="Crop image"
                title="Crop image"
                className="size-11"
              >
                <Scissors />
              </Button>
            )}
            <Button
              type="button"
              variant="glass-destructive"
              size="icon-sm"
              disabled={isUploading}
              onClick={onImageRemove}
              aria-label="Remove image"
              className="size-11"
            >
              <X />
            </Button>
          </div>

          {selectedFileName && (
            <div className="absolute right-3 bottom-3 left-3 truncate rounded-md bg-black/50 px-2 py-1 text-xs text-white backdrop-blur-md">
              {selectedFileName}
            </div>
          )}

          {isUploading && (
            <div className="bg-background/70 absolute inset-0 flex items-center justify-center backdrop-blur-sm">
              <div className="flex flex-col items-center gap-2">
                <div className="border-primary size-8 animate-spin rounded-full border-4 border-t-transparent" />
                <span className="text-sm font-medium">Uploading…</span>
              </div>
            </div>
          )}
        </div>
      ) : (
        <CoverDropzone
          id="project-image-trigger"
          inputRef={inputRef}
          onGooglePhoto={onPhoto}
          onFile={handleFile}
          disabled={isUploading || cropDisabled}
          compactOnMobile
          className="sm:aspect-[4/3]"
        >
          {isUploading && (
            <div className="bg-background/70 absolute inset-0 flex items-center justify-center rounded-xl backdrop-blur-sm">
              <div className="flex flex-col items-center gap-2">
                <div className="border-primary size-8 animate-spin rounded-full border-4 border-t-transparent" />
                <span className="text-sm font-medium">Uploading…</span>
              </div>
            </div>
          )}
        </CoverDropzone>
      )}
      {imageUrl && mobile && replaceImage}
      <input
        id="project-image-input"
        ref={inputRef}
        type="file"
        data-photo-source=""
        accept="image/*"
        hidden
        tabIndex={-1}
        aria-label={imageUrl ? 'Replace image file picker' : 'Project image'}
        onChange={onImageChange}
        disabled={isUploading || cropDisabled}
      />
      {uploadError && (
        <div className="border-destructive/30 bg-destructive/10 rounded-md border px-3 py-2">
          <p className="text-destructive-text text-xs">{uploadError}</p>
        </div>
      )}
    </div>
  );
};
