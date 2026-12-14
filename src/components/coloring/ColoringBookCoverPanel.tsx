import { GooglePhotosButton } from '@/components/image/GooglePhotosButton';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import type { ChangeEvent } from 'react';
import { Scissors, X } from 'lucide-react';
import { CoverDropzone } from '@/components/image/CoverDropzone';
import { dispatchSyntheticChange } from '@/components/projects/form-sections/dispatchSyntheticChange';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { buttonVariants } from '@/components/ui/variants';
import { cn } from '@/lib/utils';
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
  return (
    <Section label="Cover" flush="lg">
      <div className="space-y-2">
        <Label htmlFor="coloring-cover" className="sr-only">
          Cover image
        </Label>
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
            <Label
              htmlFor="coloring-cover"
              aria-disabled={isSubmitting}
              className={cn(
                buttonVariants({ variant: 'glass', size: 'sm' }),
                'min-h-11 w-full cursor-pointer justify-center',
                isSubmitting && 'pointer-events-none opacity-60'
              )}
            >
              Replace cover image
            </Label>
          </div>
        ) : (
          <CoverDropzone
            htmlFor="coloring-cover"
            onFile={file => dispatchSyntheticChange(file, onFileChange)}
            disabled={isSubmitting}
            className="aspect-[3/4] px-4"
          />
        )}
        <GooglePhotosButton
          disabled={isSubmitting || cropLoading}
          onPhoto={file => dispatchSyntheticChange(file, onFileChange)}
        />
        <Input
          id="coloring-cover"
          type="file"
          data-photo-source=""
          accept="image/*"
          onChange={onFileChange}
          disabled={isSubmitting}
          className="sr-only !h-px !w-px !border-0 !p-0"
        />
      </div>
    </Section>
  );
}
