import { lazy, Suspense, useRef, type ChangeEvent, type Ref } from 'react';
import { PhotoSourceMenu } from '@/components/image/PhotoSourceMenu';
import { isIOS } from '@/utils/ui/deviceDetection';
import { ImagePlus } from 'lucide-react';
import { ImageCropDialog } from '@/components/image/ImageCropDialog';
import ImageGallery from '@/components/projects/ImageGallery';
import { ArtworkActions, type PhotoRequest } from '@/components/shared/ArtworkActions';
import { useProgressPhoto } from '@/hooks/mutations/useProgressPhoto';
import { useColoringPageProgressNotes } from '@/hooks/queries/coloring/useColoringPageProgressNotes';
import { Button } from '@/components/ui/button';
import { ColoringService, type ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import { COLORING_PAGE_PHOTO_CROP_PRESETS } from '@/utils/image/imagePolicy';

const ArtworkPhotos = lazy(() =>
  import('@/components/shared/ArtworkPhotos').then(module => ({ default: module.ArtworkPhotos }))
);

interface ColoringPagePhotoSectionProps {
  request: PhotoRequest | null;
  onLogProgress: () => void;
  onOpen: (request: PhotoRequest | null) => void;
  page: ColoringPageDTO;
  pagePhotoUrls: string[];
  leadPhotoUrl: string | undefined;
  disabled: boolean;
  photoCropFile: File | null;
  isPhotoCropDialogOpen: boolean;
  onPhotoUpload: (event: ChangeEvent<HTMLInputElement>) => void;
  onPhotoCropDialogOpenChange: (open: boolean) => void;
  onPhotoCropComplete: (file: File) => void;
  onPhotoUseOriginal: (file: File) => void;
  onSetMainPhoto: (filename: string) => Promise<ColoringPageDTO | null>;
  onPhotoDelete: (filename: string) => Promise<ColoringPageDTO | null>;
}

interface PagePhotoUploadInputProps {
  ref?: Ref<HTMLInputElement>;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  disabled: boolean;
}

function PagePhotoUploadInput({ ref, onChange, disabled }: PagePhotoUploadInputProps) {
  return (
    <input
      ref={ref}
      type="file"
      data-photo-source=""
      accept="image/*"
      hidden
      onChange={onChange}
      aria-label="Add page photos"
      disabled={disabled}
      tabIndex={-1}
    />
  );
}

export function ColoringPagePhotoSection({
  page,
  request,
  onLogProgress,
  onOpen,
  pagePhotoUrls,
  leadPhotoUrl,
  disabled,
  photoCropFile,
  isPhotoCropDialogOpen,
  onPhotoUpload,
  onPhotoCropDialogOpenChange,
  onPhotoCropComplete,
  onPhotoUseOriginal,
  onSetMainPhoto,
  onPhotoDelete,
}: ColoringPagePhotoSectionProps) {
  const thumbnails = request ? ColoringService.getPagePhotoUrls(page, '480x600f') : [];
  const copy = useProgressPhoto('page', page.id);
  const showSources =
    !leadPhotoUrl &&
    !window.organizedGlitter?.desktop &&
    (isIOS() || window.matchMedia?.('(pointer: coarse)').matches);
  const notes = useColoringPageProgressNotes(request || showSources ? page.id : null);
  const hasProgressPhoto = notes.data?.some(note => note.imageUrl && note.imageFilename);
  const cameraRef = useRef<HTMLInputElement>(null);
  const emptyUploadInputRef = useRef<HTMLInputElement>(null);
  const manageUploadInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-4">
      <ImageCropDialog
        open={isPhotoCropDialogOpen}
        file={photoCropFile}
        title="Crop your photo"
        aspect={3 / 4}
        outputWidth={900}
        outputHeight={1200}
        presets={COLORING_PAGE_PHOTO_CROP_PRESETS}
        defaultPresetId="fit-page-3-4"
        onOpenChange={onPhotoCropDialogOpenChange}
        onCropComplete={onPhotoCropComplete}
        onUseOriginal={onPhotoUseOriginal}
      />

      <div className="relative mx-auto w-full sm:max-w-[490px]">
        <div className="mx-auto overflow-hidden rounded-2xl max-sm:portrait:max-w-[42svh]">
          {leadPhotoUrl ? (
            <ImageGallery
              imageUrl={leadPhotoUrl}
              naturalPreview
              previewFit="contain"
              size="full"
              alt={`Page ${page.pageNumber} lead artwork`}
            />
          ) : (
            <div className="bg-card border-border flex aspect-[5/4] w-full flex-col items-center justify-center gap-4 rounded-2xl border px-[7%] py-3 text-center">
              {showSources ? (
                <input
                  ref={cameraRef}
                  type="file"
                  hidden
                  accept="image/*"
                  capture="environment"
                  aria-label="Take page photo"
                  disabled={disabled}
                  onChange={onPhotoUpload}
                />
              ) : (
                <p className="text-foreground text-lg font-semibold">No photo yet</p>
              )}
              <PhotoSourceMenu
                directPhoto
                inputRef={emptyUploadInputRef}
                disabled={disabled}
                sourceList={
                  showSources
                    ? {
                        takePhoto: () => cameraRef.current?.click(),
                        chooseProgress: hasProgressPhoto
                          ? () => onOpen({ mode: 'choose' })
                          : undefined,
                      }
                    : undefined
                }
              >
                <Button type="button" className="min-h-11" disabled={disabled}>
                  Add a photo
                </Button>
              </PhotoSourceMenu>
              <PagePhotoUploadInput
                ref={emptyUploadInputRef}
                onChange={onPhotoUpload}
                disabled={disabled}
              />
            </div>
          )}
        </div>

        <ArtworkActions kind="page" onOpen={onOpen} />
      </div>
      {request && (
        <Suspense fallback={null}>
          <ArtworkPhotos
            key={page.id}
            kind="page"
            onLogProgress={onLogProgress}
            notes={notes.data ?? []}
            disabled={disabled}
            saved={pagePhotoUrls.map((url, index) => ({
              url,
              filename: page.photos[index],
              thumbnail: thumbnails[index],
              current: index === 0,
            }))}
            initialNoteId={request.noteId}
            browse={request.mode === 'browse'}
            loading={notes.isFetching}
            retry={notes.isError ? () => void notes.refetch() : undefined}
            onClose={() => onOpen(null)}
            onChoose={async ({ filename, noteId }) => {
              if (!noteId) return !!(await onSetMainPhoto(filename));
              await copy.mutateAsync({ noteId, filename, expectedPhoto: page.photos[0] ?? '' });
              return true;
            }}
            onDelete={async filename => !!(await onPhotoDelete(filename))}
            addPhoto={
              <>
                <PhotoSourceMenu directPhoto inputRef={manageUploadInputRef} disabled={disabled}>
                  <Button
                    type="button"
                    variant="link"
                    className="min-h-11 px-0"
                    disabled={disabled}
                  >
                    <ImagePlus aria-hidden="true" />
                    Add photo
                  </Button>
                </PhotoSourceMenu>
                <PagePhotoUploadInput
                  ref={manageUploadInputRef}
                  onChange={onPhotoUpload}
                  disabled={disabled}
                />
              </>
            }
          />
        </Suspense>
      )}
    </div>
  );
}
