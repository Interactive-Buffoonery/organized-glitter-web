import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { useRef, type ChangeEvent } from 'react';
import { prefersPhotoSourceList } from '@/utils/ui/deviceDetection';
import { PhotoSourceMenu } from '@/components/image/PhotoSourceMenu';
import { Scissors, X } from 'lucide-react';
import { CoverDropzone } from '@/components/image/CoverDropzone';
import { dispatchSyntheticChange } from '@/components/projects/form-sections/dispatchSyntheticChange';
import { Button } from '@/components/ui/button';
import { Section } from './ColoringBookFormPrimitives';

interface ColoringBookCoverPanelProps {
  previewUrl: string;
  isSubmitting: boolean;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemoveImage: () => void;
  onCropImage: () => void;
  cropLoading: boolean;
}

export function ColoringBookCoverPanel({
  previewUrl,
  isSubmitting,
  onFileChange,
  onRemoveImage,
  onCropImage,
  cropLoading,
}: ColoringBookCoverPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Section label="Cover" flush="lg">
      <div className="space-y-2">
        {previewUrl ? (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-lg border">
              <PrivateFileImage
                src={previewUrl}
                alt=""
                className="aspect-[3/4] w-full object-cover"
              />
              <div className="absolute top-2 right-2 flex gap-2">
                <Button
                  type="button"
                  variant="glass"
                  size="icon-sm"
                  className="size-11"
                  onClick={onCropImage}
                  disabled={isSubmitting || cropLoading}
                  aria-label="Crop cover image"
                  title="Crop cover image"
                >
                  <Scissors />
                </Button>
                <Button
                  type="button"
                  variant="glass-destructive"
                  size="icon-sm"
                  className="size-11"
                  onClick={onRemoveImage}
                  disabled={isSubmitting}
                  aria-label="Remove cover image"
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>
            <PhotoSourceMenu
              sourceList={prefersPhotoSourceList() ? {} : undefined}
              googleCompression="cover"
              inputRef={inputRef}
              disabled={isSubmitting || cropLoading}
            >
              <Button
                type="button"
                variant="glass"
                size="sm"
                className="min-h-11 w-full"
                disabled={isSubmitting || cropLoading}
              >
                Replace cover image
              </Button>
            </PhotoSourceMenu>
          </div>
        ) : (
          <CoverDropzone
            inputRef={inputRef}
            onFile={file => dispatchSyntheticChange(file, onFileChange)}
            disabled={isSubmitting || cropLoading}
            className="aspect-[3/4] px-4"
          />
        )}
        <input
          ref={inputRef}
          aria-label="Cover image"
          tabIndex={-1}
          type="file"
          data-photo-source=""
          accept="image/*"
          onChange={onFileChange}
          disabled={isSubmitting || cropLoading}
          hidden
        />
      </div>
    </Section>
  );
}
