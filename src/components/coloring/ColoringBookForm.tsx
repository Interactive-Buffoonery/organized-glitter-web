import { useInvalidFieldFocus } from '@/hooks/useInvalidFieldFocus';
import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, RefObject } from 'react';
import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import { ImageCropDialog } from '@/components/image/ImageCropDialog';
import {
  completionStatusForChange,
  hasNewCompletionDate,
  useCompletionDateStatus,
} from '@/hooks/useCompletionDateStatus';
import { ColoringBooksStatusOptions } from '@/types/pocketbase.types';
import {
  validateColoringBookForm,
  type ColoringBookFormFieldErrors,
  type ColoringBookSubmitValues,
  type ColoringBookFormValues,
} from '@/schemas/coloring/coloringBook.schema';
import type { BookIllustratorListItem } from '@/services/pocketbase/bookIllustrators.service';
import type { BookPublisherListItem } from '@/services/pocketbase/bookPublishers.service';
import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';
import type { Tag } from '@/types/tag';
import { ProjectFormFooter } from '@/components/projects/form/ProjectFormFooter';
import { cn } from '@/lib/utils';
import { focusWhenRootInteractive } from '@/utils/focusWhenRootInteractive';
import { COLORING_BOOK_MAX_PAGES } from '@/constants/coloringBookMetadata';
import { COLORING_COVER_CROP_PRESETS, normalizeImageFile } from '@/utils/image/imagePolicy';
import { useSessionDraft } from '@/hooks/useSessionDraft';
import { usePrivateFileUrl } from '@/hooks/usePrivateFileUrl';
import { notifyError } from '@/lib/notifications';
import { loadCoverForCrop } from '@/utils/image/imageUtils';
import { useAuth } from '@/hooks/useAuth';
import { useRecoverableDraft } from '@/hooks/drafts/useRecoverableDraft';
import { useDirtyFormGuard } from '@/hooks/useDirtyFormGuard';
import {
  coloringBookDraftValues,
  isColoringBookDraftValues,
  restoreColoringBookDraft,
} from '@/hooks/drafts/formDraftAdapters';
import {
  DraftPhotoReminder,
  DraftRecoveryPanel,
  DraftStorageError,
} from '@/components/drafts/DraftRecoveryPanel';
import { ColoringBookConflict } from './ColoringBookConflict';
import { Section } from './ColoringBookFormPrimitives';
import { ColoringBookAcquisitionFields } from './ColoringBookAcquisitionFields';
import { ColoringBookBibliographyFields } from './ColoringBookBibliographyFields';
import { ColoringBookCoverPanel } from './ColoringBookCoverPanel';
import { ColoringBookIdentityFields } from './ColoringBookIdentityFields';
import { ColoringBookNotesFields } from './ColoringBookNotesFields';
import { ColoringBookSourceFields } from './ColoringBookSourceFields';
import { ColoringBookStatusFields } from './ColoringBookStatusFields';
import { ColoringBookTagManager } from './ColoringBookTagManager';

interface ColoringBookFormProps {
  sessionDraftKey?: string;
  accountId?: string;
  initialBook?: ColoringBookDTO;
  coverUrl?: string;
  formId?: string;
  saveButtonId?: string;
  layout?: 'page' | 'drawer';
  showFooter?: boolean;
  publishers: BookPublisherListItem[];
  illustrators: BookIllustratorListItem[];
  isSubmitting?: boolean;
  submitLabel: string;
  submittingLabel?: string;
  onCancel: () => void;
  onSubmit: (
    values: ColoringBookSubmitValues,
    onConfirmedSave: () => void,
    expectedRevision?: number,
    changedTagIds?: string[]
  ) => Promise<boolean>;
  expectedRevisionOverride?: number;
  onKeepDraft?: (reviewedRevision?: number) => Promise<boolean>;
  onSessionDraftConflict?: (conflict: boolean) => void;
  onDraftBlockChange?: (blocked: boolean) => void;
  draftRetireRef?: RefObject<(() => void) | null>;
  dismissRef?: RefObject<(() => boolean) | null>;
  onCreatePublisher: (name: string) => Promise<{ id: string; name: string }>;
  onCreateIllustrator: (name: string) => Promise<{ id: string; name: string }>;
}

type ColoringSessionDraft = {
  values: ColoringBookFormValues;
  statusBeforeDateChange: ColoringBookFormValues['status'] | null;
  missingPhoto: boolean;
  cropFile: File | null;
  baselineRevision?: number;
};

const EMPTY_VALUES: ColoringBookFormValues = {
  title: '',
  totalPages: 1,
  status: ColoringBooksStatusOptions.purchased,
  series: '',
  theme: '',
  isbn: '',
  publicationYear: '',
  edition: '',
  language: '',
  sourceUrl: '',
  datePurchased: '',
  dateReceived: '',
  dateStarted: '',
  dateCompleted: '',
  bookFormat: '',
  notes: '',
  isMystery: false,
  publisher: '',
  illustrator: '',
  tags: [],
  coverImage: null,
  coverImageRemoved: false,
};

const toInitialValues = (book?: ColoringBookDTO): ColoringBookFormValues => {
  if (!book) return EMPTY_VALUES;
  return {
    title: book.title,
    totalPages: book.totalPages,
    status: book.status,
    series: book.series,
    theme: book.theme,
    isbn: book.isbn,
    publicationYear: book.publicationYear ?? '',
    edition: book.edition,
    language: book.language as ColoringBookFormValues['language'],
    sourceUrl: book.sourceUrl,
    datePurchased: book.datePurchased,
    dateReceived: book.dateReceived,
    dateStarted: book.dateStarted,
    dateCompleted: book.dateCompleted,
    bookFormat: book.bookFormat as ColoringBookFormValues['bookFormat'],
    notes: book.notes,
    isMystery: book.isMystery,
    publisher: book.publisherId,
    illustrator: book.illustratorId,
    tags: book.tags ?? [],
    coverImage: null,
    coverImageRemoved: false,
  };
};

function sameTagIds(left: Tag[] = [], right: Tag[] = []) {
  const leftIds = new Set(left.map(tag => tag.id));
  const rightIds = new Set(right.map(tag => tag.id));
  return leftIds.size === rightIds.size && left.every(tag => rightIds.has(tag.id));
}

export function ColoringBookForm({
  sessionDraftKey,
  accountId,
  initialBook,
  coverUrl,
  formId,
  saveButtonId,
  layout = 'page',
  showFooter = true,
  publishers,
  illustrators,
  isSubmitting = false,
  submitLabel,
  submittingLabel,
  onCancel,
  onSubmit,
  expectedRevisionOverride,
  onKeepDraft,
  onSessionDraftConflict,
  onDraftBlockChange,
  draftRetireRef,
  dismissRef,
  onCreatePublisher,
  onCreateIllustrator,
}: ColoringBookFormProps) {
  const [initialValues] = useState(() => toInitialValues(initialBook));
  const restored = useSessionDraft<ColoringSessionDraft>(
    sessionDraftKey,
    accountId,
    (): ColoringSessionDraft | undefined =>
      values !== initialValues || cropFile
        ? {
            values,
            statusBeforeDateChange,
            missingPhoto,
            cropFile,
            baselineRevision:
              expectedRevisionOverride ?? restoredBaselineRevision ?? initialBookRevision,
          }
        : undefined,
    draft => {
      restoredSessionDraft.current = draft;
      setValues(draft.values);
      setPreviewUrl(draft.values.coverImageRemoved ? '' : (coverUrl ?? ''));
      setCropFile(draft.cropFile);
      setStatusBeforeDateChange(draft.statusBeforeDateChange ?? null);
      setMissingPhoto(draft.missingPhoto ?? false);
    }
  );
  const restoredSessionDraft = useRef(restored);
  const [values, setValues] = useState<ColoringBookFormValues>(
    () => restoredSessionDraft.current?.values ?? initialValues
  );
  const [cropFile, setCropFile] = useState<File | null>(
    restoredSessionDraft.current?.cropFile ?? null
  );
  const [restoredCoverImage] = useState(values.coverImage);
  const [initialBookUpdatedAt] = useState(initialBook?.updatedAt);
  const [initialBookRevision] = useState(initialBook?.revision ?? 0);
  const restoredBaselineRevision = restoredSessionDraft.current?.baselineRevision;
  useEffect(() => {
    onSessionDraftConflict?.(
      typeof restoredBaselineRevision === 'number' &&
        restoredBaselineRevision !== initialBookRevision
    );
  }, [initialBookRevision, onSessionDraftConflict, restoredBaselineRevision]);
  const [missingPhoto, setMissingPhoto] = useState(
    restoredSessionDraft.current?.missingPhoto ?? false
  );
  const { requestChange, dialog, triggerRef } = useCompletionStatusConfirmation({
    countsAsFinished: false,
    subject: 'book',
  });
  const {
    statusBeforeDateChange,
    setStatusBeforeDateChange,
    statusForStatusChange,
    statusForDateChange,
  } = useCompletionDateStatus<ColoringBookFormValues['status']>(
    'completed',
    restoredSessionDraft.current?.statusBeforeDateChange
  );
  const { user } = useAuth();
  const [ownerAccountId, setOwnerAccountId] = useState<string | null>(user?.id ?? null);
  useEffect(() => {
    if (!ownerAccountId && user?.id) setOwnerAccountId(user.id);
  }, [ownerAccountId, user?.id]);
  const draft = useRecoverableDraft({
    kind: initialBook ? 'coloring-book-edit' : 'coloring-book-new',
    ownerAccountId,
    recordId: initialBook?.id,
    baseline: coloringBookDraftValues(initialValues),
    values: coloringBookDraftValues(
      values,
      missingPhoto || Boolean(cropFile),
      statusBeforeDateChange
    ),
    baselineUpdatedAt: initialBookUpdatedAt,
    validate: isColoringBookDraftValues,
    onRestore: saved => {
      setValues(restoreColoringBookDraft(saved, user?.id ?? ''));
      setStatusBeforeDateChange(saved.statusBeforeDateChange ?? null);
      setMissingPhoto(saved.hadNewPhoto);
      setPreviewUrl(saved.fields.coverImageRemoved ? '' : (coverUrl ?? ''));
    },
  });
  const [isSubmitLocked, setIsSubmitLocked] = useState(false);
  const submitLockRef = useRef(false);
  const isSaving = isSubmitting || isSubmitLocked;
  const { allowLeave, confirmDiscard, markChanged } = useDirtyFormGuard({
    isDirty: draft.dirty,
    isSaving,
    onDiscard: draft.discardOnConfirmedLeave,
  });
  const retireDraft = draft.saved;
  useEffect(() => {
    if (!draftRetireRef) return;
    const retire = () => {
      retireDraft();
      allowLeave();
    };
    draftRetireRef.current = retire;
    return () => {
      if (draftRetireRef.current === retire) draftRetireRef.current = null;
    };
  }, [draftRetireRef, retireDraft, allowLeave]);
  useEffect(() => {
    if (!dismissRef) return;
    const dismiss = () => confirmDiscard(onCancel);
    dismissRef.current = dismiss;
    return () => {
      if (dismissRef.current === dismiss) dismissRef.current = null;
    };
  }, [dismissRef, confirmDiscard, onCancel]);
  const photoChoicePending = missingPhoto && !values.coverImage && !values.coverImageRemoved;
  const draftBlocked = draft.pending || photoChoicePending;
  const saveBlocked = draftBlocked || Boolean(onKeepDraft);
  useEffect(() => onDraftBlockChange?.(draftBlocked), [onDraftBlockChange, draftBlocked]);
  useEffect(() => {
    if (expectedRevisionOverride === undefined || !saveButtonId) return;
    return focusWhenRootInteractive(document.getElementById(saveButtonId));
  }, [expectedRevisionOverride, saveButtonId]);
  const [fieldErrors, setFieldErrors] = useState<ColoringBookFormFieldErrors>({});
  const [previewUrl, setPreviewUrl] = useState(values.coverImageRemoved ? '' : (coverUrl ?? ''));
  const cropSourceUrl = usePrivateFileUrl(coverUrl);
  const [recropFile, setRecropFile] = useState<File | null>(null);
  const [loadingCover, setLoadingCover] = useState(false);

  useEffect(() => {
    if (!loadingCover) return;
    if (isSaving || !previewUrl || cropFile) {
      setLoadingCover(false);
      return;
    }

    let active = true;
    void loadCoverForCrop(cropSourceUrl)
      .then(file => {
        if (active) setRecropFile(file);
      })
      .catch(() => {
        if (active) notifyError('Could not load image for cropping', 'Please try again.');
      })
      .finally(() => {
        if (active) setLoadingCover(false);
      });
    return () => {
      active = false;
    };
  }, [cropSourceUrl, loadingCover, isSaving, previewUrl, cropFile]);

  useEffect(() => {
    if (!restoredCoverImage) return;
    const url = URL.createObjectURL(restoredCoverImage);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [restoredCoverImage]);

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const applyField = <K extends keyof ColoringBookFormValues>(
    field: K,
    value: ColoringBookFormValues[K],
    status: ColoringBookFormValues['status']
  ) => {
    markChanged();
    setValues(current => ({
      ...current,
      [field]: value,
      ...(field === 'dateCompleted' ? { status } : {}),
    }));
    setFieldErrors(current => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const setField = <K extends keyof ColoringBookFormValues>(
    field: K,
    value: ColoringBookFormValues[K]
  ) => {
    let status = values.status;
    if (field === 'status') {
      status = statusForStatusChange(
        value as ColoringBookFormValues['status'],
        values.dateCompleted,
        initialBook?.dateCompleted
      );
      const nextStatus = status;
      void requestChange(
        values.status,
        nextStatus,
        values.dateCompleted,
        () => {
          markChanged();
          setFieldErrors(current => {
            if (!current.status) return current;
            const next = { ...current };
            delete next.status;
            return next;
          });
          setValues(previous =>
            previous.status !== values.status
              ? previous
              : {
                  ...previous,
                  status: completionStatusForChange(
                    value as ColoringBookFormValues['status'],
                    previous.dateCompleted,
                    initialBook?.dateCompleted,
                    'completed'
                  ),
                }
          );
        },
        initialBook?.status ?? ''
      );
      return;
    }
    if (field === 'dateCompleted') {
      status = statusForDateChange(
        String(value ?? ''),
        values.dateCompleted,
        values.status,
        initialBook?.dateCompleted
      );
    }
    applyField(field, value, status);
  };

  const applyCoverImage = (file: File | null) => {
    if (file) setMissingPhoto(false);
    setField('coverImage', file);
    setField('coverImageRemoved', false);
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(file ? URL.createObjectURL(file) : (coverUrl ?? ''));
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;

    const normalizedFile = normalizeImageFile(file);
    setCropFile(normalizedFile);
  };

  const handleRemoveImage = () => {
    setMissingPhoto(false);
    setCropFile(null);
    setRecropFile(null);
    setField('coverImage', null);
    setField('coverImageRemoved', true);
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await submitValues();
  };

  const { fieldsRef, focusInvalidField } = useInvalidFieldFocus<HTMLFormElement>();

  const tagsChanged = !sameTagIds(values.tags, initialValues.tags);
  const expectedRevision =
    expectedRevisionOverride ?? restoredBaselineRevision ?? initialBookRevision;
  const submitValues = async () => {
    if (isSaving || submitLockRef.current || saveBlocked) return false;

    const validation = validateColoringBookForm(values, {
      existingTotalPages: initialBook?.totalPages,
    });
    setFieldErrors(validation.fieldErrors);
    if (!validation.isValid || !validation.values) {
      focusInvalidField();
      return false;
    }

    submitLockRef.current = true;
    setIsSubmitLocked(true);
    try {
      const onConfirmedSave = () => {
        draft.saved();
        allowLeave();
      };
      if (!initialBook) return await onSubmit(validation.values, onConfirmedSave);
      const changedTagIds = tagsChanged
        ? (validation.values.tags ?? []).map(tag => tag.id)
        : undefined;
      return changedTagIds === undefined
        ? await onSubmit(validation.values, onConfirmedSave, expectedRevision)
        : await onSubmit(validation.values, onConfirmedSave, expectedRevision, changedTagIds);
    } finally {
      submitLockRef.current = false;
      setIsSubmitLocked(false);
    }
  };
  const handleCancel = () => {
    confirmDiscard(onCancel);
  };

  const sharedProps = { values, fieldErrors, isSubmitting: isSaving, setField };
  const isDrawerLayout = layout === 'drawer';
  const statusAndTags = (
    <>
      <ColoringBookStatusFields
        triggerRef={triggerRef}
        {...sharedProps}
        completionDateHint={Boolean(
          hasNewCompletionDate(values.dateCompleted, initialBook?.dateCompleted) &&
          values.status === 'completed'
        )}
      />
      <ColoringBookTagManager
        selectedTags={(values.tags ?? []) as Tag[]}
        disabled={isSaving}
        onTagsChange={tags => setField('tags', tags as ColoringBookFormValues['tags'])}
      />
    </>
  );

  if (ownerAccountId && ownerAccountId !== user?.id) {
    return <p className="text-muted-foreground text-sm">Loading your form…</p>;
  }

  return (
    <form
      ref={fieldsRef}
      id={formId}
      onSubmit={handleSubmit}
      onReset={event => {
        event.preventDefault();
        handleCancel();
      }}
    >
      {dialog}
      {initialBook && onKeepDraft && (
        <ColoringBookConflict
          book={initialBook}
          draft={values}
          showTagDifference={tagsChanged && !sameTagIds(values.tags, initialBook.tags)}
          originalTitle={initialValues.title}
          expectedRevision={expectedRevision}
          publishers={publishers}
          illustrators={illustrators}
          onKeepDraft={onKeepDraft}
        />
      )}
      {draft.recoverable && (
        <DraftRecoveryPanel
          changedOnServer={draft.recoverable.baselineUpdatedAt !== initialBook?.updatedAt}
          onRestore={draft.restore}
          onDiscard={draft.discard}
        />
      )}
      {draft.storageFailed && <DraftStorageError />}
      {photoChoicePending && <DraftPhotoReminder onContinue={() => setMissingPhoto(false)} />}
      <div
        {...(draft.pending ? { inert: true } : {})}
        data-testid="coloring-book-form-layout"
        className={cn(
          'grid grid-cols-1 pb-6',
          isDrawerLayout ? 'gap-8' : 'gap-x-12 lg:grid-cols-[minmax(0,1fr)_320px]'
        )}
      >
        <div
          className={cn('min-w-0 self-start', !isDrawerLayout && 'lg:col-start-1 lg:row-start-1')}
        >
          <ColoringBookIdentityFields
            {...sharedProps}
            publishers={publishers.map(publisher => ({ id: publisher.id, name: publisher.name }))}
            illustrators={illustrators.map(illustrator => ({
              id: illustrator.id,
              name: illustrator.name,
            }))}
            onCreatePublisher={onCreatePublisher}
            onCreateIllustrator={onCreateIllustrator}
          />
        </div>

        <aside
          className={cn(
            isDrawerLayout
              ? 'order-none'
              : 'order-2 lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1'
          )}
        >
          <ColoringBookCoverPanel
            previewUrl={previewUrl}
            isSubmitting={isSaving}
            onFileChange={handleFileChange}
            onRemoveImage={handleRemoveImage}
            cropLoading={loadingCover}
            onCropImage={() => {
              if (values.coverImage) setRecropFile(values.coverImage);
              else setLoadingCover(true);
            }}
          />
          {statusAndTags}
        </aside>
        <div
          className={cn(
            'min-w-0',
            isDrawerLayout ? 'order-none' : 'order-3 lg:order-none lg:col-start-1 lg:row-start-2'
          )}
        >
          <ColoringBookBibliographyFields
            {...sharedProps}
            maxTotalPages={Math.max(COLORING_BOOK_MAX_PAGES, initialBook?.totalPages ?? 0)}
          />
          <ColoringBookAcquisitionFields {...sharedProps} />
          <Section label="Source and notes">
            <ColoringBookSourceFields {...sharedProps} />
            <ColoringBookNotesFields {...sharedProps} />
          </Section>
        </div>
      </div>

      {showFooter ? (
        <ProjectFormFooter
          saveButtonId={saveButtonId}
          submitting={isSaving}
          disabled={saveBlocked}
          onCancel={handleCancel}
          onSubmit={() => void submitValues()}
          submitLabel={submitLabel}
          submittingLabel={submittingLabel ?? submitLabel}
        />
      ) : null}

      <ImageCropDialog
        open={Boolean(recropFile ?? cropFile)}
        file={recropFile ?? cropFile}
        title="Crop your cover"
        aspect={3 / 4}
        outputWidth={900}
        outputHeight={1200}
        presets={COLORING_COVER_CROP_PRESETS}
        defaultPresetId="cover-3-4"
        onOpenChange={open => {
          if (!open) {
            setRecropFile(null);
            setCropFile(null);
          }
        }}
        onCropComplete={applyCoverImage}
        onUseOriginal={recropFile ? undefined : applyCoverImage}
      />
    </form>
  );
}
