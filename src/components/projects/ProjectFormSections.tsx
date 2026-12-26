import type { ProjectFormUpdate } from '@/hooks/useProjectFormState';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { notifyError } from '@/lib/notifications';
import { usePrivateFileUrl } from '@/hooks/usePrivateFileUrl';
import { ALBUM_LIMIT } from '@/features/project-cover-album/coverAlbumCommands';
import { loadCoverForCrop } from '@/utils/image/imageUtils';
import { useImageUpload } from '@/hooks/useImageUpload';
import { useNumberInput } from '@/hooks/useNumberInput';
import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import {
  completionStatusForChange,
  hasNewCompletionDate,
  useCompletionDateStatus,
} from '@/hooks/useCompletionDateStatus';
import { RemoveCoverDialog } from '@/components/projects/RemoveCoverDialog';
import { ProjectCoverImageSection } from '@/components/projects/form-sections/ProjectCoverImageSection';
import { ProjectMoreDetailsSection } from '@/components/projects/form-sections/ProjectMoreDetailsSection';
import { ProjectDatesSection } from '@/components/projects/form-sections/ProjectDatesSection';
import { ProjectKitInfoSection } from '@/components/projects/form-sections/ProjectKitInfoSection';
import { ProjectSourceNotesSection } from '@/components/projects/form-sections/ProjectSourceNotesSection';
import { ProjectSpecsSection } from '@/components/projects/form-sections/ProjectSpecsSection';
import { ProjectStatusSection } from '@/components/projects/form-sections/ProjectStatusSection';
import { ProjectTitleSection } from '@/components/projects/form-sections/ProjectTitleSection';
import type { ProjectFormFieldErrors } from '@/schemas/project.schema';
import type { Project, ProjectFormValues } from '@/types/project';
import { InlineTagManager } from '@/components/tags/InlineTagManager';
import type { Tag } from '@/types/tag';
import type { CreateCompanyData } from '@/hooks/mutations/useCompanyMutations';
import type { CreateArtistData } from '@/hooks/mutations/useArtistMutations';

import {
  initialProjectImageState,
  transitionProjectImage,
  imageChangeFromFields,
  imageChangeFields,
} from './projectImageState';
import { Section } from './form-sections/ProjectFormSectionPrimitives';

const EMPTY_FIELD_ERRORS: ProjectFormFieldErrors = {};

interface ProjectFormSectionsProps {
  savedProject?: Project;
  formData: ProjectFormValues;
  companies: string[];
  artists: string[];
  isSubmitting: boolean;
  onChange: (update: ProjectFormUpdate) => void;
  savedDateCompleted?: string | null;
  savedStatus?: ProjectFormValues['status'];
  statusBeforeDateChange?: ProjectFormValues['status'] | null;
  onStatusBeforeDateChange?: (status: ProjectFormValues['status'] | null) => void;
  fieldErrors?: ProjectFormFieldErrors;
  onDraftCompany?: (data: CreateCompanyData) => void;
  onDraftArtist?: (data: CreateArtistData) => void;
}

const ProjectFormSections = ({
  savedProject,
  formData,
  companies,
  artists,
  isSubmitting,
  onChange,
  savedDateCompleted,
  savedStatus,
  statusBeforeDateChange,
  onStatusBeforeDateChange,
  fieldErrors = EMPTY_FIELD_ERRORS,
  onDraftCompany,
  onDraftArtist,
}: ProjectFormSectionsProps) => {
  const { requestChange, dialog, triggerRef } = useCompletionStatusConfirmation();
  const imageUploadHook = useImageUpload('project-images', 'project-image');
  const { preview, applyProcessedImage } = imageUploadHook;
  const cropSourceUrl = usePrivateFileUrl(preview || formData.imageUrl);
  const [projectTags, setProjectTags] = useState<Tag[]>(formData.tags || []);
  const [imageState, setImageState] = useState(() => ({
    ...initialProjectImageState,
    change: imageChangeFromFields(formData),
  }));
  const imageStateRef = useRef(imageState);
  const transitionImage = useCallback((event: Parameters<typeof transitionProjectImage>[1]) => {
    const next = transitionProjectImage(imageStateRef.current, event);
    imageStateRef.current = next;
    setImageState(next);
    return next;
  }, []);
  const cropFile = imageState.crop.phase === 'open' ? imageState.crop.file : null;
  const isCropDialogOpen = imageState.crop.phase === 'open';
  const restoredImageFile = useRef(formData.imageFile);
  const { statusForStatusChange, statusForDateChange } = useCompletionDateStatus<
    ProjectFormValues['status']
  >('completed', statusBeforeDateChange, onStatusBeforeDateChange);

  useEffect(() => {
    if (
      restoredImageFile.current &&
      formData.imageFile === restoredImageFile.current &&
      !formData.imageRemoved &&
      !preview
    ) {
      applyProcessedImage(restoredImageFile.current);
    }
  }, [formData.imageFile, formData.imageRemoved, preview, applyProcessedImage]);

  useEffect(() => {
    transitionImage({
      type: 'source-changed',
      change: imageChangeFromFields({
        imageFile: formData.imageFile,
        imageRemoved: formData.imageRemoved,
        archivePreviousImage: formData.archivePreviousImage,
      }),
    });
  }, [
    formData.imageFile,
    formData.imageUrl,
    formData.imageRemoved,
    formData.archivePreviousImage,
    isSubmitting,
    transitionImage,
  ]);

  useEffect(() => {
    setProjectTags(formData.tags || []);
  }, [formData.tags]);

  const handleInputChange = useCallback(
    (field: keyof ProjectFormValues, value: ProjectFormValues[keyof ProjectFormValues]) => {
      if (field !== 'status') {
        onChange(previous => ({ ...previous, [field]: value }));
        return;
      }
      const { status, dateCompleted } = formData;
      const next = statusForStatusChange(
        value as ProjectFormValues['status'],
        dateCompleted,
        savedDateCompleted
      );
      const applyStatus = () =>
        onChange(previous =>
          previous.status !== status
            ? previous
            : {
                ...previous,
                status: completionStatusForChange(
                  value as ProjectFormValues['status'],
                  previous.dateCompleted,
                  savedDateCompleted,
                  'completed'
                ),
              }
        );
      void requestChange(status, next, dateCompleted, applyStatus, savedStatus ?? '');
    },
    [formData, requestChange, onChange, savedDateCompleted, savedStatus, statusForStatusChange]
  );

  const handleImageChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      transitionImage({ type: 'close-crop' });
      const imageSelectionVersion = transitionImage({ type: 'select' }).selection;
      const file = await imageUploadHook.handleImageChange(event);
      if (file && imageSelectionVersion === imageStateRef.current.selection) {
        const next = transitionImage({ type: 'selected', id: imageSelectionVersion, file });
        onChange(previous => ({ ...previous, ...imageChangeFields(next.change) }));
      }
    },
    [imageUploadHook, onChange, transitionImage]
  );

  const removeImage = useCallback(
    (archive: boolean) => {
      restoredImageFile.current = null;
      imageUploadHook.handleImageRemove();
      const next = transitionImage({ type: 'remove', archive });
      onChange(previous => ({ ...previous, ...imageChangeFields(next.change) }));
    },
    [imageUploadHook, onChange, transitionImage]
  );
  const hasSavedCover = Boolean(formData.imageUrl);
  const [removeCoverDialogOpen, setRemoveCoverDialogOpen] = useState(false);
  const removeCoverOpener = useRef<HTMLElement | null>(null);
  const albumFull = (savedProject?.album?.length ?? 0) >= ALBUM_LIMIT;
  const handleImageRemove = useCallback(
    (event?: React.MouseEvent<HTMLElement>) => {
      if (hasSavedCover && albumFull) {
        transitionImage({ type: 'close-crop' });
        removeCoverOpener.current = event?.currentTarget ?? null;
        setRemoveCoverDialogOpen(true);
        return;
      }
      const { change } = imageStateRef.current;
      removeImage(hasSavedCover || (change.type !== 'keep' && change.archive));
      requestAnimationFrame(() => document.getElementById('project-image-trigger')?.focus());
    },
    [albumFull, hasSavedCover, removeImage, transitionImage]
  );

  const handleOpenCropDialog = useCallback(async () => {
    const remoteCropVersion = transitionImage({ type: 'load-crop' }).revision;
    const localFile = formData.imageFile ?? imageUploadHook.processedFile;
    if (localFile) {
      transitionImage({ type: 'open-crop', file: localFile });
      return;
    }

    try {
      const file = await loadCoverForCrop(cropSourceUrl);
      transitionImage({ type: 'loaded-crop', id: remoteCropVersion, file });
    } catch {
      const { crop } = imageStateRef.current;
      if (crop.phase !== 'loading' || crop.id !== remoteCropVersion) return;
      transitionImage({ type: 'crop-failed', id: remoteCropVersion });
      notifyError('Could not load image for cropping', 'Please try again.');
    }
  }, [formData.imageFile, imageUploadHook.processedFile, cropSourceUrl, transitionImage]);

  const handleApplyImage = useCallback(
    (file: File) => {
      imageUploadHook.applyProcessedImage(file);
      const next = transitionImage({ type: 'apply', file });
      onChange(previous => ({ ...previous, ...imageChangeFields(next.change) }));
    },
    [imageUploadHook, onChange, transitionImage]
  );

  const handleTagsChange = useCallback(
    (tags: Tag[]) => {
      setProjectTags(tags);
      onChange(previous => ({ ...previous, tags }));
    },
    [onChange]
  );

  const handleDateChange = useCallback(
    (field: keyof ProjectFormValues, value: string) => {
      if (field === 'dateCompleted') {
        const status = statusForDateChange(
          value,
          formData.dateCompleted,
          formData.status,
          savedDateCompleted
        );
        onChange(previous => ({
          ...previous,
          dateCompleted: value,
          status,
        }));
        return;
      }
      handleInputChange(field, value || null);
    },
    [formData, handleInputChange, onChange, savedDateCompleted, statusForDateChange]
  );

  const totalDiamondsProps = useNumberInput(value => handleInputChange('totalDiamonds', value));
  const colorCountProps = useNumberInput(value => handleInputChange('colorCount', value));
  const widthProps = useNumberInput(value => handleInputChange('width', value));
  const heightProps = useNumberInput(value => handleInputChange('height', value));

  const statusSection = (
    <ProjectStatusSection
      triggerRef={triggerRef}
      formData={formData}
      isSubmitting={isSubmitting}
      fieldErrors={fieldErrors}
      completionDateHint={Boolean(
        hasNewCompletionDate(formData.dateCompleted, savedDateCompleted) &&
        formData.status === 'completed'
      )}
      onFieldChange={handleInputChange}
    />
  );
  const kitInfoSection = (
    <ProjectKitInfoSection
      formData={formData}
      companies={companies}
      artists={artists}
      isSubmitting={isSubmitting}
      fieldErrors={fieldErrors}
      onFieldChange={handleInputChange}
      onDraftCompany={onDraftCompany}
      onDraftArtist={onDraftArtist}
    />
  );

  return (
    <>
      {dialog}
      <RemoveCoverDialog
        open={removeCoverDialogOpen}
        onOpenChange={setRemoveCoverDialogOpen}
        getReturnFocus={() =>
          hasSavedCover
            ? removeCoverOpener.current
            : document.getElementById('project-image-trigger')
        }
        onDelete={() => {
          setRemoveCoverDialogOpen(false);
          removeImage(false);
        }}
      />
      <div className="min-w-0 lg:col-start-1 lg:row-start-1">
        <Section label="Basics" flush="always">
          <ProjectTitleSection
            formData={formData}
            isSubmitting={isSubmitting}
            fieldErrors={fieldErrors}
            onFieldChange={handleInputChange}
          />
          {kitInfoSection}
        </Section>
      </div>

      <aside className="order-2 lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <ProjectCoverImageSection
          imageUrl={imageUploadHook.preview || formData.imageUrl || ''}
          isUploading={imageUploadHook.uploading}
          uploadError={fieldErrors.imageFile || imageUploadHook.error}
          selectedFileName={imageUploadHook.file?.name}
          cropFile={cropFile}
          isCropDialogOpen={isCropDialogOpen}
          onPhoto={file => transitionImage({ type: 'open-crop', file, replacement: true })}
          onImageChange={handleImageChange}
          onImageRemove={handleImageRemove}
          onCropImage={handleOpenCropDialog}
          cropDisabled={isSubmitting || imageState.crop.phase === 'loading'}
          onCropDialogClose={() => transitionImage({ type: 'close-crop' })}
          onCropComplete={handleApplyImage}
          onUseOriginalImage={
            imageState.change.type === 'keep' &&
            !(imageState.crop.phase === 'open' && imageState.crop.replacement)
              ? undefined
              : handleApplyImage
          }
        />

        {statusSection}
        <Section label="Tags">
          <InlineTagManager
            initialTags={projectTags}
            onTagsChange={handleTagsChange}
            className={`[&_button]:min-h-11 ${isSubmitting ? 'pointer-events-none opacity-50' : ''}`}
          />
        </Section>
      </aside>
      <div className="order-3 min-w-0 lg:order-none lg:col-start-1 lg:row-start-2">
        <ProjectSpecsSection
          formData={formData}
          isSubmitting={isSubmitting}
          fieldErrors={fieldErrors}
          totalDiamondsProps={totalDiamondsProps}
          colorCountProps={colorCountProps}
          widthProps={widthProps}
          heightProps={heightProps}
          onFieldChange={handleInputChange}
        />

        {!!import.meta.env.OG_BETA_FEATURES && (
          <ProjectMoreDetailsSection
            savedProject={savedProject}
            formData={formData}
            isSubmitting={isSubmitting}
            fieldErrors={fieldErrors}
            onFieldChange={handleInputChange}
          />
        )}

        <ProjectDatesSection
          formData={formData}
          isSubmitting={isSubmitting}
          fieldErrors={fieldErrors}
          onDateChange={handleDateChange}
        />

        <ProjectSourceNotesSection
          formData={formData}
          isSubmitting={isSubmitting}
          fieldErrors={fieldErrors}
          onFieldChange={handleInputChange}
        />
      </div>
    </>
  );
};

export default ProjectFormSections;
