import { useContext, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ChevronDown, Loader2 } from 'lucide-react';
import { useCompletionStatusConfirmation } from '@/hooks/useCompletionStatusConfirmation';
import MainLayout from '@/components/layout/MainLayout';
import ColoringBookEditDrawer from '@/components/coloring/ColoringBookEditDrawer';
import { ColoringBookDetailActions } from '@/components/coloring/detail/ColoringBookDetailActions';
import { ColoringDetailUnavailable } from '@/components/coloring/detail/ColoringDetailUnavailable';
import { ColoringDetailRefreshNotice } from '@/components/coloring/detail/ColoringDetailRefreshNotice';
import { ColoringDetailRetryAnnouncements } from '@/components/coloring/detail/ColoringDetailRetryAnnouncements';
import {
  BookFields,
  ColoringBookDetailsSection,
} from '@/components/coloring/detail/ColoringBookDetailsSection';
import { type ColoringBookMetadataItem } from '@/components/coloring/detail/coloringBookDetailData';
import { ColoringBookHero } from '@/components/coloring/detail/ColoringBookHero';
import { ColoringBookNotesSection } from '@/components/coloring/detail/ColoringBookNotesSection';
import { ColoringBookPagesSection } from '@/components/coloring/detail/ColoringBookPagesSection';
import { ColoringBookTagManager } from '@/components/coloring/ColoringBookTagManager';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { textLinkActionClass } from '@/components/ui/variants';
import { SectionHeading } from '@/components/shared/Section';
import { notify } from '@/lib/notifications';
import { useAuth } from '@/hooks/useAuth';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { formatKitDate } from '@/components/projects/projectDetailDates';
import { safeKitUrl } from '@/components/projects/projectDetailUrl';
import { hasSessionDraft } from '@/services/auth/sessionRecovery';
import { sessionDraftKeys } from '@/services/auth/sessionDraftKeys';
import { useBookIllustrators } from '@/hooks/queries/coloring/useBookIllustrators';
import { useBookPublishers } from '@/hooks/queries/coloring/useBookPublishers';
import { useColoringBook } from '@/hooks/queries/coloring/useColoringBook';
import { useColoringBookTags } from '@/hooks/queries/coloring/useColoringBookTags';
import {
  useColoringBookPages,
  useColoringBookPagePhotos,
} from '@/hooks/queries/coloring/useColoringBookPages';
import { useDeleteColoringBook } from '@/hooks/mutations/coloring/useDeleteColoringBook';
import { useSyncColoringBookTags } from '@/hooks/mutations/coloring/useSyncColoringBookTags';
import { useUpdateColoringBook } from '@/hooks/mutations/coloring/useUpdateColoringBook';
import { useAppReady } from '@/hooks/useAppReady';
import { useDetailRetryState } from '@/hooks/coloring/useDetailRetryState';
import { usePageMetadata } from '@/hooks/usePageMetadata';
import { ColoringService } from '@/services/pocketbase/coloring.service';
import { ErrorHandler } from '@/services/pocketbase/base/ErrorHandler';
import { isServiceResponseError } from '@/types/shared';
import type { ColoringBooksStatusOptions as ColoringBookStatus } from '@/types/pocketbase.types';
import {
  getColoringBookFormatLabel,
  getColoringBookLanguageLabel,
  getColoringCompletedPages,
} from '@/components/coloring/coloringBookPresentation';
import type { Tag } from '@/types/tag';
import {
  ColoringLibraryReturnContext,
  getColoringDashboardReturnPath,
  OVERVIEW_PATH,
} from './coloringBookNavigation';

const ColoringBookDetail = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const getLibraryReturnOffset = useContext(ColoringLibraryReturnContext);
  const { user } = useAuth();
  const timezone = useUserTimezone();

  const bookQuery = useColoringBook(id);
  const book = bookQuery.data;
  const bookRetry = useDetailRetryState('coloring book', `${id}:${location.key}`);
  const pagesRetry = useDetailRetryState('coloring book pages', `${id}:${location.key}`);
  const [retryError, setRetryError] = useState<unknown>(null);
  const displayedBookError = bookQuery.error ?? (bookRetry.isRetrying ? retryError : null);
  const bookFailure = displayedBookError ? ErrorHandler.handleError(displayedBookError) : null;
  const bookAccessFailed = ErrorHandler.isAccessFailure(bookFailure?.type);
  const pagesQuery = useColoringBookPages(id);
  const photosQuery = useColoringBookPagePhotos(id, user?.id);
  const retryBook = () => {
    setRetryError(bookQuery.error);
    void bookRetry.retry(async () => !(await bookQuery.refetch()).isError);
  };
  const retryPages = () => {
    void pagesRetry.retry(async () => !(await pagesQuery.refetch()).isError);
  };
  const tagsQuery = useColoringBookTags(id);
  const publishersQuery = useBookPublishers(user?.id);
  const illustratorsQuery = useBookIllustrators(user?.id);
  const { requestChange, dialog, triggerRef } = useCompletionStatusConfirmation({
    countsAsFinished: false,
    subject: 'book',
  });
  const updateBook = useUpdateColoringBook();
  const updateStatus = useUpdateColoringBook('coloring_book_status_update');
  const updatePending = updateBook.isPending || updateStatus.isPending;
  const deleteBook = useDeleteColoringBook();
  const syncBookTags = useSyncColoringBookTags();
  const [editDrawerOpen, setEditDrawerOpen] = useState(() =>
    id && user?.id
      ? hasSessionDraft(sessionDraftKeys.coloringBookEdit(id, 'drawer'), user.id)
      : false
  );
  const returnState = location.state as { returnTo?: unknown } | null;
  const dashboardPath = getColoringDashboardReturnPath(
    returnState?.returnTo ?? new URLSearchParams(location.search).get('returnTo')
  );
  // Dismiss splash on mount; book detail still uses in-app loading UI.
  useAppReady();

  usePageMetadata({
    title:
      book && !bookAccessFailed
        ? `${book.title || 'Untitled coloring book'} | Organized Glitter`
        : bookQuery.isLoading
          ? 'Coloring book details | Organized Glitter'
          : bookFailure && bookFailure.type !== 'not_found'
            ? 'Coloring book unavailable | Organized Glitter'
            : 'Coloring book not found | Organized Glitter',
  });
  const pages = useMemo(() => pagesQuery.data ?? [], [pagesQuery.data]);
  const tags = book?.tags?.length ? book.tags : (tagsQuery.data ?? []);

  const publisherName = useMemo(() => {
    if (!book?.publisherId) return book?.publisherName ?? '';
    return (
      publishersQuery.data?.items.find(publisher => publisher.id === book.publisherId)?.name ??
      book.publisherName ??
      ''
    );
  }, [book?.publisherId, book?.publisherName, publishersQuery.data?.items]);

  const illustratorName = useMemo(() => {
    if (!book?.illustratorId) return book?.illustratorName ?? '';
    return (
      illustratorsQuery.data?.items.find(illustrator => illustrator.id === book.illustratorId)
        ?.name ??
      book.illustratorName ??
      ''
    );
  }, [book?.illustratorId, book?.illustratorName, illustratorsQuery.data?.items]);

  const coverUrl = book?.coverImage ? ColoringService.getCoverImageUrl(book) : '';

  const handleStatusChange = async (status: ColoringBookStatus) => {
    if (!book || status === book.status) return;
    return requestChange(book.status, status, book.dateCompleted, async () => {
      try {
        await updateStatus.mutateAsync({ bookId: book.id, patch: { status } });
      } catch (error) {
        notify({
          kind: 'error',
          title: 'Status update failed',
          description: error instanceof Error ? error.message : 'Please try again.',
        });
      }
    });
  };

  const handleDelete = async () => {
    if (!book) return;
    try {
      await deleteBook.mutateAsync(book.id);
      navigate(dashboardPath);
    } catch (error) {
      notify({
        kind: 'error',
        title: 'Delete failed',
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    }
  };

  const handleNotesSave = async (nextNotes: string) => {
    if (!book) return;
    try {
      await updateBook.mutateAsync({ bookId: book.id, patch: { notes: nextNotes } });
    } catch (error) {
      notify({
        kind: 'error',
        title: 'Notes did not save',
        description: error instanceof Error ? error.message : 'Please try again.',
      });
      throw error;
    }
  };

  const handleTagsChange = async (nextTags: Tag[]) => {
    if (!book) return;
    try {
      const result = await syncBookTags.mutateAsync({
        bookId: book.id,
        tagIds: nextTags.map(tag => tag.id),
      });
      if (isServiceResponseError(result)) {
        notify({
          kind: 'warning',
          title: "Tags didn't save",
          description: result.error?.message || 'Please try again.',
        });
        return;
      }
    } catch (error) {
      notify({
        kind: 'error',
        title: "Tags didn't save",
        description: error instanceof Error ? error.message : 'Please try again.',
      });
    }
  };

  if (bookQuery.isLoading && !bookRetry.isRetrying) {
    return (
      <MainLayout>
        <ColoringDetailRetryAnnouncements
          primary={bookRetry.announcement}
          secondary={pagesRetry.announcement}
          loadingText="Loading coloring book"
        />
        <div
          className="container mx-auto flex min-h-[50vh] items-center justify-center gap-2 px-4"
          aria-hidden="true"
        >
          <Loader2 className="text-muted-foreground size-8 animate-spin" aria-hidden="true" />
        </div>
      </MainLayout>
    );
  }

  if (!book || bookAccessFailed) {
    return (
      <MainLayout>
        <ColoringDetailRetryAnnouncements
          primary={bookRetry.announcement}
          secondary={pagesRetry.announcement}
        />
        <ColoringDetailUnavailable
          kind="book"
          error={displayedBookError}
          backPath={dashboardPath}
          backLabel={dashboardPath === OVERVIEW_PATH ? 'Back to Overview' : 'Back to coloring'}
          onRetry={retryBook}
          isRetrying={bookRetry.isRetrying}
        />
      </MainLayout>
    );
  }

  const publisherUrl = publishersQuery.data?.items.find(
    publisher => publisher.id === book.publisherId
  )?.website_url;
  const sourceHref = safeKitUrl(book.sourceUrl);
  const detailItems: ColoringBookMetadataItem[] = [
    { label: 'Publisher', value: publisherName, href: publisherUrl },
    { label: 'Illustrator', value: illustratorName },
    { label: 'Series', value: book.series },
    { label: 'Theme', value: book.theme },
    { label: 'ISBN', value: book.isbn },
    { label: 'Publication year', value: book.publicationYear },
    { label: 'Edition', value: book.edition },
    {
      label: 'Language',
      value: book.language ? getColoringBookLanguageLabel(book.language) : '',
    },
    { label: 'Format', value: book.bookFormat ? getColoringBookFormatLabel(book) : '' },
    { label: 'Source link', value: sourceHref && new URL(sourceHref).hostname, href: sourceHref },
  ];
  const date = (value?: string) => {
    const formatted = value ? formatKitDate(value, timezone) : null;
    return formatted ? [formatted.day, formatted.year].filter(Boolean).join(', ') : '';
  };
  const dates: ColoringBookMetadataItem[] = [
    { label: 'Bought', value: date(book.datePurchased) },
    { label: 'Arrived', value: date(book.dateReceived) },
    { label: 'Started', value: date(book.dateStarted) },
    { label: 'Finished', value: date(book.dateCompleted) },
  ];
  const highlights = [...detailItems, ...dates].filter(
    item => item.value && ['Format', 'Bought', 'Started', 'Finished'].includes(item.label)
  );
  const openEditDrawer = () => setEditDrawerOpen(true);
  const completedPercent =
    book.totalPages > 0 ? Math.round((100 * getColoringCompletedPages(book)) / book.totalPages) : 0;

  return (
    <MainLayout>
      {dialog}
      <ColoringDetailRetryAnnouncements
        primary={bookRetry.announcement}
        secondary={pagesRetry.announcement}
      />
      <section className="mx-auto max-w-[1200px] space-y-3 px-4 py-3 lg:px-7">
        <ColoringBookDetailActions
          dashboardPath={dashboardPath}
          onLibraryBack={() => {
            const offset = getLibraryReturnOffset(dashboardPath, location.key);
            if (offset === null) return false;
            navigate(offset);
            return true;
          }}
          updatePending={updatePending}
          onEdit={openEditDrawer}
          onDelete={handleDelete}
        />

        {bookFailure && (
          <ColoringDetailRefreshNotice
            kind="book"
            retryable={bookFailure.retryable}
            onRetry={retryBook}
            isRetrying={bookRetry.isRetrying}
          />
        )}

        <div className="grid min-w-0 items-start gap-y-3 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-x-10 lg:gap-y-5">
          <div
            className={`contents lg:col-start-1 lg:row-start-1 lg:grid lg:items-start lg:gap-x-8 lg:gap-y-2 ${coverUrl ? 'lg:grid-cols-[minmax(9rem,26%)_minmax(0,1fr)]' : 'lg:grid-cols-1'}`}
          >
            <header className="order-1 flex min-w-0 items-start gap-4 lg:contents">
              {coverUrl && (
                <div className="flex w-24 shrink-0 flex-col items-center lg:row-span-3 lg:w-full">
                  <PrivateFileImage
                    src={coverUrl}
                    alt={`Cover of ${book.title || 'Untitled coloring book'}`}
                    className="aspect-[3/4] w-full rounded-lg object-contain"
                  />
                  <button
                    type="button"
                    className={textLinkActionClass}
                    onClick={openEditDrawer}
                    disabled={updatePending}
                  >
                    Change cover
                  </button>
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h1 className="font-handwritten text-3xl leading-tight tracking-tight wrap-anywhere md:text-4xl">
                    {book.title || 'Untitled coloring book'}
                  </h1>
                  {book.isMystery && (
                    <span className="bg-primary/10 text-primary rounded-lg px-2 py-1 text-xs">
                      Mystery
                    </span>
                  )}
                </div>
                <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-sm wrap-anywhere">
                  <span className="hidden sm:contents">
                    {publisherName &&
                      (publisherUrl ? (
                        <a
                          href={publisherUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={textLinkActionClass}
                        >
                          {publisherName}
                        </a>
                      ) : (
                        <span>{publisherName}</span>
                      ))}
                  </span>
                  {illustratorName && <span>Illustrated by {illustratorName}</span>}
                  {book.series && <span className="hidden sm:inline">{book.series}</span>}
                </div>
                {!coverUrl && (
                  <button
                    type="button"
                    className={textLinkActionClass}
                    onClick={openEditDrawer}
                    disabled={updatePending}
                  >
                    Add cover
                  </button>
                )}
              </div>
            </header>

            <section
              className="order-5 flex flex-wrap items-center gap-x-3 gap-y-1 lg:order-2"
              aria-label="Tags"
            >
              <SectionHeading>Tags</SectionHeading>
              <ColoringBookTagManager
                selectedTags={tags}
                disabled={updatePending || syncBookTags.isPending}
                onTagsChange={handleTagsChange}
                withSection={false}
              />
            </section>

            <div className="order-3">
              <ColoringBookNotesSection
                key={book.id}
                bookId={book.id}
                accountId={user?.id}
                notes={book.notes || ''}
                onSave={handleNotesSave}
                readOnly={updatePending}
              />
            </div>
          </div>

          <aside
            className="group/details contents lg:col-start-2 lg:row-start-1 lg:block"
            aria-label="Book details"
          >
            <div className="order-2 space-y-1">
              <ColoringBookHero
                book={book}
                coverUrl=""
                updatePending={updatePending}
                savingStatus={updateStatus.isPending}
                triggerRef={triggerRef}
                onStatusChange={handleStatusChange}
              />
              <p className="text-muted-foreground text-sm max-lg:sr-only">
                {completedPercent}% completed
              </p>
            </div>
            {highlights.length > 0 && (
              <div className="hidden lg:mt-2 lg:block lg:group-has-[details[open]]/details:hidden">
                <BookFields items={highlights} onEdit={openEditDrawer} />
              </div>
            )}
            <details className="group border-border/60 order-6 min-w-0 lg:mt-6 lg:border-t lg:pt-4">
              <summary className="hover:text-link focus-visible:ring-ring flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-sm text-base font-semibold tracking-tight focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                About this book
                <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
              </summary>
              <ColoringBookDetailsSection
                items={detailItems}
                dates={dates}
                onEdit={openEditDrawer}
                showHeading={false}
              />
            </details>
          </aside>

          <div className="order-4 min-w-0 lg:col-span-2 lg:row-start-2">
            {photosQuery.isError && (
              <ColoringDetailRefreshNotice
                kind="book"
                message="Could not load page progress photos. Saved page photos are still available."
                retryable={ErrorHandler.handleError(photosQuery.error).retryable}
                onRetry={() => {
                  void photosQuery.refetch();
                }}
                isRetrying={photosQuery.isFetching}
              />
            )}
            <ColoringBookPagesSection
              key={book.id}
              book={book}
              pages={pages}
              accountId={user?.id}
              latestPhotos={photosQuery.isError ? {} : photosQuery.data}
              isLoading={pagesQuery.isLoading}
              error={pagesQuery.error}
              hasLoadedData={Boolean(pagesQuery.data)}
              isFetching={pagesQuery.isFetching}
              isRetrying={pagesRetry.isRetrying}
              onRetry={retryPages}
              returnTo={dashboardPath}
            />
          </div>
        </div>
        {editDrawerOpen ? (
          <ColoringBookEditDrawer
            key={`${user?.id ?? 'signed-out'}:${book.id}`}
            bookId={book.id}
            isOpen={editDrawerOpen}
            onOpenChange={setEditDrawerOpen}
          />
        ) : null}
      </section>
    </MainLayout>
  );
};

export default ColoringBookDetail;
