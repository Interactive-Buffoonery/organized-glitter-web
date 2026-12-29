import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { getColoringBookSaveErrorMessage } from '@/components/coloring/getColoringBookSaveErrorMessage';
import type { useColoringBook } from '@/hooks/queries/coloring/useColoringBook';
import { hasErrorStatus } from '@/services/errors';

import { useUpdateColoringBook } from '@/hooks/mutations/coloring/useUpdateColoringBook';
import { refreshColoringBookAfterFormSave } from '@/hooks/mutations/coloring/coloringMutationCache';
import { notify } from '@/lib/notifications';
import type { ColoringBookSubmitValues } from '@/schemas/coloring/coloringBook.schema';
import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';
import { createLogger } from '@/utils/logger';

const logger = createLogger('useSaveColoringBookEdit');

const trimOrEmpty = (value?: string) => value?.trim() ?? '';

const publicationYearForEdit = (nextYear: number | undefined, previousYear: number | undefined) =>
  nextYear ?? (previousYear === undefined ? undefined : 0);

const notifySafely = (notification: Parameters<typeof notify>[0]) => {
  try {
    notify(notification);
  } catch (error) {
    logger.error('Notification failed after coloring book update', error);
  }
};

export function useSaveColoringBookEdit(
  book: ColoringBookDTO | undefined,
  refetch: ReturnType<typeof useColoringBook>['refetch'],
  onSaved: (id: string) => void
) {
  const [conflict, setConflict] = useState(false);
  const [acceptedRevision, setAcceptedRevision] = useState<number>();
  const queryClient = useQueryClient();
  const updateBook = useUpdateColoringBook();

  const handleSubmit = async (
    values: ColoringBookSubmitValues,
    onConfirmedSave: () => void,
    expectedRevision?: number,
    changedTagIds?: string[]
  ) => {
    if (!book) return false;

    try {
      const result = await updateBook.mutateAsync({
        bookId: book.id,
        patch: {
          title: values.title.trim(),
          ...(values.totalPages !== book.totalPages ? { total_pages: values.totalPages } : {}),
          status: values.status,
          series: trimOrEmpty(values.series),
          theme: trimOrEmpty(values.theme),
          isbn: trimOrEmpty(values.isbn),
          source_url: trimOrEmpty(values.sourceUrl),
          notes: trimOrEmpty(values.notes),
          edition: trimOrEmpty(values.edition),
          date_purchased: values.datePurchased ?? '',
          date_received: values.dateReceived ?? '',
          date_started: values.dateStarted ?? '',
          date_completed: values.dateCompleted ?? '',
          publication_year: publicationYearForEdit(values.publicationYear, book.publicationYear),
          book_format: values.bookFormat || '',
          language: values.language || '',
          is_mystery: values.isMystery,
          publisher: values.publisher || '',
          illustrator: values.illustrator || '',
          cover_image: values.coverImage ?? (values.coverImageRemoved ? '' : undefined),
        },
        tagIds: changedTagIds,
        onConfirmedSave,
        expectedRevision: expectedRevision ?? book.revision ?? 0,
      });

      const refreshed = refreshColoringBookAfterFormSave(queryClient, 'update');
      // Lowering the page count deletes pages, which the cached page list would still offer.
      if (values.totalPages !== book.totalPages) await refreshed;

      if (result.tagSyncError) {
        notifySafely({
          kind: 'warning',
          title: "Coloring book updated, but tags didn't save",
          description: 'Open the book to retry your tags.',
        });
      }

      onSaved(book.id);
      return true;
    } catch (error) {
      if (hasErrorStatus(error, 409)) {
        setConflict(true);
        return false;
      }
      notify({
        kind: 'error',
        title: 'Could not update coloring book',
        description: getColoringBookSaveErrorMessage(error),
      });
      return false;
    }
  };

  const acceptLatestRevision = async (reviewedRevision?: number) => {
    if (!book) return false;
    const latest = await refetch();
    if (
      latest.isError ||
      !latest.data ||
      latest.data.id !== book.id ||
      latest.data.userId !== book.userId
    ) {
      notify({
        kind: 'error',
        title: 'Could not load latest coloring book',
        description: 'Your edits are still here. Try again.',
      });
      return false;
    }
    if (reviewedRevision === undefined) return false;
    if (latest.data.revision !== reviewedRevision) {
      notify({
        kind: 'warning',
        title: 'This book changed again',
        description: 'Check the latest saved details before continuing.',
      });
      return false;
    }
    setAcceptedRevision(reviewedRevision);
    setConflict(false);
    return true;
  };

  return {
    conflict,
    setConflict,
    acceptedRevision,
    acceptLatestRevision,
    handleSubmit,
    isPending: updateBook.isPending,
  };
}
