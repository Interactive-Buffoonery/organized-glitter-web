import { ImageCropDialog } from '@/components/image/ImageCropDialog';
import type { useProgressNoteForm } from '@/hooks/useProgressNoteForm';
import { PROGRESS_NOTE_CROP_PRESETS } from '@/utils/image/imagePolicy';

type CropProps = Pick<
  ReturnType<typeof useProgressNoteForm>,
  | 'isCropDialogOpen'
  | 'cropFile'
  | 'setIsCropDialogOpen'
  | 'handleCropComplete'
  | 'handleUseOriginalImage'
  | 'handleCropDialogClosed'
>;

export function ProgressNoteCropDialog({
  isCropDialogOpen,
  cropFile,
  setIsCropDialogOpen,
  handleCropComplete,
  handleUseOriginalImage,
  handleCropDialogClosed,
}: CropProps) {
  return (
    <ImageCropDialog
      open={isCropDialogOpen}
      file={cropFile}
      title="Crop progress photo"
      aspect={4 / 3}
      outputWidth={1200}
      outputHeight={900}
      presets={PROGRESS_NOTE_CROP_PRESETS}
      defaultPresetId="fit-4-3"
      onOpenChange={setIsCropDialogOpen}
      onCropComplete={handleCropComplete}
      onUseOriginal={handleUseOriginalImage}
      onAfterClose={handleCropDialogClosed}
    />
  );
}
