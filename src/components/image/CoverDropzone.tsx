import { useState, type DragEvent, type ReactNode, type RefObject } from 'react';
import { prefersPhotoSourceList } from '@/utils/ui/deviceDetection';
import { PhotoSourceMenu } from '@/components/image/PhotoSourceMenu';
import { Upload } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CoverDropzoneProps {
  id?: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onGooglePhoto?: (file: File) => void;
  onFile: (file: File) => void;
  disabled?: boolean;
  compactOnMobile?: boolean;
  className?: string;
  children?: ReactNode;
}

export function CoverDropzone({
  id,
  inputRef,
  onGooglePhoto,
  onFile,
  disabled = false,
  compactOnMobile = false,
  className,
  children,
}: CoverDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (event: DragEvent) => {
    event.preventDefault();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file && !disabled) onFile(file);
  };

  const mobile = prefersPhotoSourceList();
  const sources = (
    <PhotoSourceMenu
      sourceList={mobile ? { triggerId: id } : undefined}
      googleCompression="cover"
      inputRef={inputRef}
      disabled={disabled}
      onGooglePhoto={onGooglePhoto}
    >
      <button
        type="button"
        id={id}
        disabled={disabled}
        aria-disabled={disabled}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'group bg-muted/20 relative flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 text-center transition-all',
          'border-border/60 hover:border-primary/60 hover:bg-muted/30',
          'focus-visible:border-primary focus-visible:ring-ring/50 focus-visible:ring-2',
          isDragging && 'border-primary bg-primary/5 ring-primary/30 ring-2 ring-offset-2',
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
          compactOnMobile && 'max-sm:min-h-14 max-sm:flex-row max-sm:border-solid',
          className
        )}
      >
        {compactOnMobile && (
          <span className="text-primary flex items-center gap-2 text-sm font-medium sm:hidden">
            <Upload aria-hidden className="size-5" />
            Add cover
          </span>
        )}
        <div className={cn('flex flex-col items-center gap-2', compactOnMobile && 'max-sm:hidden')}>
          <div className="bg-background/60 mb-1 rounded-full p-3 shadow-sm backdrop-blur-md transition-transform group-hover:-translate-y-0.5">
            <Upload className="text-muted-foreground group-hover:text-primary size-6" />
          </div>
          <span className="text-foreground text-sm font-medium">
            Drag & drop, or{' '}
            <span className="text-primary underline-offset-4 group-hover:underline">
              {window.organizedGlitter?.desktop ? 'choose a photo' : 'choose a file'}
            </span>
          </span>
          <span className="text-muted-foreground text-xs">JPG, PNG, GIF, WebP or HEIC</span>
        </div>
        {children}
      </button>
    </PhotoSourceMenu>
  );

  if (!mobile) return sources;
  return (
    <div
      className={cn('relative w-full rounded-xl', isDragging && 'ring-primary ring-2')}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {sources}
      {children}
    </div>
  );
}
