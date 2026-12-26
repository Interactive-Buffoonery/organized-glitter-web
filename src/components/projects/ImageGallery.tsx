import { mobile } from '@/preview/mobile';
import { PhotoViewer, type Album } from '@/preview/PhotoViewer';
import { useState, type ReactNode } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Maximize, ExternalLink, Loader2, RefreshCw, Image as ImageIcon, X } from 'lucide-react';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/variants';
import { cn } from '@/lib/utils';
import { ImageErrorBoundary } from '@/components/error/ComponentErrorBoundaries';
import { logger } from '@/utils/logger';
import { isPlaceholderImage } from '@/utils/image/imageUtils';
import { VisuallyHidden } from '@/components/ui/visually-hidden';
import FallbackImage from './FallbackImage';
import { usePrivateFileUrl } from '@/hooks/usePrivateFileUrl';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { loadedPhotoUrls } from '@/contexts/privateFileTokenState';
import { photoThumbnailUrl } from '@/services/pocketbase/coloringThumbnails';

type PreviewFit = 'cover' | 'contain';
type ImageContentMode = 'preview' | 'modal';
type ImageLoadStatus = 'fallback' | 'error' | 'loading' | 'loaded';
type RenderedImageLoadStatus = Exclude<ImageLoadStatus, 'fallback'>;

interface ImageGalleryProps {
  album?: Album;
  dialog?: { open: boolean; onOpenChange: (open: boolean) => void };
  imageUrl: string;
  /** Smaller file for the preview. The opened photo always uses `imageUrl`. */
  previewUrl?: string;
  alt: string;
  instagramStyle?: boolean;
  naturalPreview?: boolean;
  previewClassName?: string;
  /**
   * Controls how the preview image sits inside the preview box. `instagramStyle`
   * chooses the box ratio, while `previewFit` chooses crop versus letterbox.
   */
  previewFit?: PreviewFit;
  size?: 'small' | 'medium' | 'large' | 'full';
  /** Pinned to the preview photo's top-left corner once it loads. Needs `previewFit="contain"`. */
  overlay?: ReactNode;
}

const ImageGallery = ({
  dialog,
  album,
  imageUrl,
  previewUrl,
  alt,
  instagramStyle = false,
  naturalPreview = false,
  previewClassName,
  previewFit = 'cover',
  size = 'medium',
  overlay,
}: ImageGalleryProps) => {
  const [localOpen, setLocalOpen] = useState(false);
  const { open, onOpenChange } = dialog ?? { open: localOpen, onOpenChange: setLocalOpen };
  const [retryNonce, setRetryNonce] = useState(0);
  const privateImageUrl = usePrivateFileUrl(imageUrl);

  const retry = () => {
    setRetryNonce(n => n + 1);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ImageGalleryBody
        open={open}
        key={`${imageUrl}:${retryNonce}`}
        imageUrl={imageUrl}
        previewUrl={previewUrl}
        canOpenInNewTab={privateImageUrl === imageUrl}
        alt={alt}
        instagramStyle={instagramStyle}
        naturalPreview={naturalPreview}
        previewClassName={previewClassName}
        previewFit={previewFit}
        size={size}
        overlay={overlay}
        album={album}
        retryNonce={retryNonce}
        onRetry={retry}
        onClose={() => onOpenChange(false)}
      />
    </Dialog>
  );
};

type ImageGalleryBodyProps = { open: boolean } & Required<
  Pick<ImageGalleryProps, 'instagramStyle' | 'naturalPreview' | 'previewFit' | 'size'>
> &
  Pick<ImageGalleryProps, 'imageUrl' | 'previewUrl' | 'alt' | 'overlay' | 'previewClassName'> & {
    album?: Album;
    canOpenInNewTab: boolean;
    retryNonce: number;
    onRetry: () => void;
    onClose: () => void;
  };

const ImageGalleryBody = ({
  open,
  imageUrl,
  previewUrl,
  album,
  canOpenInNewTab,
  alt,
  instagramStyle,
  naturalPreview,
  previewClassName,
  previewFit,
  size,
  overlay,
  retryNonce,
  onRetry,
  onClose,
}: ImageGalleryBodyProps) => {
  const [previewStatus, setPreviewStatus] = useState<RenderedImageLoadStatus>('loading');
  const [modalStatus, setModalStatus] = useState<RenderedImageLoadStatus>('loading');
  const [photoRatio, setPhotoRatio] = useState(1);
  // Only a copy that already loaded, such as a grid tile, so opening a photo directly adds no download.
  const [placeholderUrl] = useState(() => {
    const thumbnail = photoThumbnailUrl(imageUrl);
    return previewUrl && previewUrl !== thumbnail && loadedPhotoUrls.has(thumbnail)
      ? thumbnail
      : undefined;
  });
  const previewRatio = naturalPreview ? Math.max(4 / 5, photoRatio) : instagramStyle ? 1 : 4 / 3;

  const shouldUseFallback =
    !imageUrl || imageUrl.includes('example.com') || isPlaceholderImage(imageUrl);
  const previewImageLoadStatus: ImageLoadStatus = shouldUseFallback ? 'fallback' : previewStatus;
  const modalImageLoadStatus: ImageLoadStatus = shouldUseFallback ? 'fallback' : modalStatus;
  const loadedPreviewUrl = previewStatus === 'loaded' ? previewUrl : undefined;

  const maxSize = {
    small: 'max-w-[200px]',
    medium: 'max-w-[400px]',
    large: 'max-w-[500px]',
    full: 'max-w-none',
  }[size];

  const handlePreviewSize = ({ currentTarget }: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = currentTarget;
    if (naturalPreview && naturalHeight) setPhotoRatio(naturalWidth / naturalHeight);
  };

  const handleImageError = (mode: ImageContentMode) => {
    logger.error('Image render error:', { imageUrl });
    if (mode === 'preview') {
      setPreviewStatus('error');
      return;
    }

    setModalStatus('error');
  };

  return (
    <>
      <div className={`relative ${maxSize} mx-auto`}>
        <DialogTrigger asChild>
          <button
            type="button"
            className="group relative block w-full cursor-pointer border-0 bg-transparent p-0"
            aria-label={`View larger image: ${alt}`}
          >
            <div className={cn('w-full overflow-hidden rounded-lg', previewClassName)}>
              <AspectRatio ratio={previewRatio} className="w-full">
                <ImageErrorBoundary alt={alt} originalUrl={imageUrl}>
                  <div className="relative size-full">
                    <ImageContent
                      imageUrl={previewUrl ?? imageUrl}
                      placeholderUrl={placeholderUrl}
                      onPlaceholderLoad={handlePreviewSize}
                      alt={alt}
                      previewFit={previewFit}
                      retryNonce={retryNonce}
                      mode="preview"
                      overlay={overlay}
                      status={previewImageLoadStatus}
                      onRetry={onRetry}
                      onLoad={event => {
                        handlePreviewSize(event);
                        setPreviewStatus('loaded');
                      }}
                      onError={() => handleImageError('preview')}
                    />
                  </div>
                </ImageErrorBoundary>
              </AspectRatio>
            </div>
            {previewImageLoadStatus === 'loaded' && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                <Maximize className="size-6 text-white" />
              </div>
            )}
          </button>
        </DialogTrigger>
        {previewImageLoadStatus === 'error' && (
          <Button
            type="button"
            onClick={onRetry}
            variant="link"
            size="sm"
            className="absolute inset-x-0 bottom-4 z-10 mx-auto w-fit gap-1 text-xs [&_svg]:size-3"
          >
            <RefreshCw />
            Try again
          </Button>
        )}
      </div>

      {mobile && !shouldUseFallback ? (
        open && (
          <PhotoViewer
            album={album ?? { urls: [imageUrl], index: 0 }}
            previewUrl={loadedPreviewUrl}
            alt={alt}
            close={onClose}
          />
        )
      ) : (
        <DialogContent
          showCloseButton={false}
          className="image-gallery-dialog max-w-4xl border-0 bg-transparent p-0 shadow-none"
        >
          <VisuallyHidden>
            <DialogHeader>
              <DialogTitle>Image gallery</DialogTitle>
              <DialogDescription>
                View a larger version of the image. Use Close, press Escape, or click outside to
                dismiss.
              </DialogDescription>
            </DialogHeader>
          </VisuallyHidden>
          <div className="w-full rounded-lg bg-black/90 p-2">
            <ImageErrorBoundary alt={alt} originalUrl={imageUrl}>
              <div className="relative">
                {shouldUseFallback ? (
                  <FallbackImage alt={alt} originalUrl={imageUrl} className="max-h-[80vh]" />
                ) : (
                  <ImageContent
                    imageUrl={imageUrl}
                    previewUrl={loadedPreviewUrl}
                    alt={alt}
                    previewFit={previewFit}
                    retryNonce={retryNonce}
                    mode="modal"
                    status={modalImageLoadStatus}
                    onRetry={onRetry}
                    onLoad={() => setModalStatus('loaded')}
                    onError={() => handleImageError('modal')}
                  />
                )}
                <div className="absolute top-2 right-2 z-10 flex gap-2">
                  {!shouldUseFallback && modalImageLoadStatus === 'error' && (
                    <Button
                      type="button"
                      onClick={onRetry}
                      size="icon"
                      variant="secondary"
                      className="bg-background/80 hover:bg-background/90 size-9 rounded-full pointer-coarse:size-11 [&_svg]:size-5"
                      aria-label="Retry loading image"
                    >
                      <RefreshCw aria-hidden="true" />
                    </Button>
                  )}
                  {!shouldUseFallback && modalImageLoadStatus !== 'error' && canOpenInNewTab && (
                    <a
                      href={imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open image in new tab"
                      className={cn(
                        buttonVariants({ variant: 'secondary', size: 'icon' }),
                        'bg-background/80 hover:bg-background/90 size-9 rounded-full pointer-coarse:size-11 [&_svg]:size-5'
                      )}
                    >
                      <ExternalLink aria-hidden="true" />
                    </a>
                  )}
                  <Button
                    type="button"
                    variant="glass"
                    size="icon-sm"
                    className="pointer-coarse:size-11"
                    aria-label="Close"
                    onClick={onClose}
                  >
                    <X aria-hidden="true" />
                    <span className="sr-only">Close</span>
                  </Button>
                </div>
              </div>
            </ImageErrorBoundary>
          </div>
        </DialogContent>
      )}
    </>
  );
};

interface ImageContentProps {
  imageUrl: string;
  /** Already loaded smaller file, shown until `imageUrl` arrives. */
  previewUrl?: string;
  /** Already loaded thumbnail, shown in the preview box until `imageUrl` arrives. */
  placeholderUrl?: string;
  onPlaceholderLoad?: React.ReactEventHandler<HTMLImageElement>;
  alt: string;
  previewFit: PreviewFit;
  retryNonce: number;
  mode: ImageContentMode;
  overlay?: ReactNode;
  status: ImageLoadStatus;
  onRetry: () => void;
  onLoad: React.ReactEventHandler<HTMLImageElement>;
  onError: () => void;
}

const ImageContent = ({
  imageUrl,
  previewUrl,
  placeholderUrl,
  onPlaceholderLoad,
  alt,
  previewFit,
  retryNonce,
  mode,
  overlay,
  status,
  onRetry,
  onLoad,
  onError,
}: ImageContentProps) => {
  const imageClasses =
    mode === 'modal'
      ? 'w-full h-auto max-h-[80vh] object-contain mx-auto'
      : previewFit === 'contain'
        ? 'size-full object-contain'
        : 'size-full object-cover transition-transform group-hover:scale-105 duration-300';

  const pinOverlay = mode === 'preview' && previewFit === 'contain' && overlay != null;
  const imageProps = {
    src: imageUrl,
    alt,
    loading: 'lazy' as const,
    // Decode with the swap so the photo never blinks out as the thumbnail goes away.
    decoding: placeholderUrl ? ('sync' as const) : ('async' as const),
    onLoad,
    onError,
  };

  if (status === 'fallback') {
    return (
      <div className="bg-muted text-muted-foreground flex size-full flex-col items-center justify-center p-4">
        <div className="text-muted-foreground mb-2">
          <ImageIcon className="mx-auto size-12" />
        </div>
        <p className="text-center text-sm">No image available</p>
        <p className="text-muted-foreground mt-1 text-center text-xs">
          URL: {imageUrl ? imageUrl.substring(0, 50) + '...' : 'None'}
        </p>
      </div>
    );
  }

  if (previewUrl) {
    // The preview stays in place to hold the size, so the photo swaps in without moving anything.
    return (
      <>
        <PrivateFileImage
          src={previewUrl}
          alt=""
          className={cn(imageClasses, status === 'loaded' && 'invisible')}
        />
        <PrivateFileImage
          key={retryNonce}
          {...imageProps}
          // Decode with the swap so the preview never blinks out before the photo paints.
          decoding="sync"
          className={cn(
            imageClasses,
            'absolute inset-0 h-full',
            status !== 'loaded' && 'opacity-0'
          )}
        />
        {status === 'error' && (
          <div className="bg-muted text-muted-foreground relative flex flex-col items-center p-2">
            <p role="status" className="text-center text-sm">
              Image failed to load
            </p>
            <Button
              type="button"
              onClick={onRetry}
              variant="link"
              size="sm"
              className="mt-2 h-auto gap-1 p-0 text-xs [&_svg]:size-3"
            >
              <RefreshCw />
              Try again
            </Button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      {status === 'loading' && (
        <div className="bg-secondary/50 absolute inset-0 flex items-center justify-center">
          <Loader2 className="text-muted-foreground size-6 animate-spin" />
          {placeholderUrl && (
            <PrivateFileImage
              src={placeholderUrl}
              alt=""
              onLoad={onPlaceholderLoad}
              className={cn(
                'absolute inset-0 size-full',
                previewFit === 'contain' ? 'object-contain' : 'object-cover'
              )}
            />
          )}
        </div>
      )}
      {pinOverlay ? (
        <div className="[container-type:size] grid size-full place-items-center">
          <div className="relative">
            {/* Shrinks to fit the box but never upscales, so a small photo keeps its own size */}
            <PrivateFileImage
              key={retryNonce}
              {...imageProps}
              className="block max-h-[100cqh] max-w-[100cqw] object-contain"
            />
            {status === 'loaded' && overlay}
          </div>
        </div>
      ) : (
        <PrivateFileImage key={retryNonce} {...imageProps} className={imageClasses} />
      )}
      {status === 'error' && (
        <div className="bg-muted text-muted-foreground absolute inset-0 flex size-full flex-col items-center justify-center p-4">
          <div className="text-muted-foreground mb-2">
            <ImageIcon className="mx-auto size-12" />
          </div>
          <p role="status" className="text-center text-sm">
            Image failed to load
          </p>
          {mode === 'modal' && (
            <Button
              type="button"
              onClick={onRetry}
              variant="link"
              size="sm"
              className="mt-2 h-auto gap-1 p-0 text-xs [&_svg]:size-3"
            >
              <RefreshCw />
              Try again
            </Button>
          )}
        </div>
      )}
    </>
  );
};

export default ImageGallery;
