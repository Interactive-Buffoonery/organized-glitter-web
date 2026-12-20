import { collectionsEnabled } from '@/features/collections/flags';
import { useCollectionReturn } from '@/features/collections/useCollectionReturn';
import type { PhotoRequest } from '@/components/shared/ArtworkActions';
import { useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ColoringPageCommandPanel } from '@/components/coloring/detail/page/ColoringPageCommandPanel';
import {
  ColoringPageDetailHeader,
  ColoringPageNavigation,
} from '@/components/coloring/detail/page/ColoringPageDetailHeader';
import { ColoringPagePhotoSection } from '@/components/coloring/detail/page/ColoringPagePhotoSection';
import { ColoringDetailUnavailable } from '@/components/coloring/detail/ColoringDetailUnavailable';
import { ColoringDetailRefreshNotice } from '@/components/coloring/detail/ColoringDetailRefreshNotice';
import { ColoringDetailRetryAnnouncements } from '@/components/coloring/detail/ColoringDetailRetryAnnouncements';
import { ColoringPageProgressNotes } from '@/components/coloring/ColoringPageProgressNotes';
import MainLayout from '@/components/layout/MainLayout';
import { useColoringPageCommandExecutor } from '@/hooks/coloring/useColoringPageCommandExecutor';
import { useColoringPageDetailData } from '@/hooks/coloring/useColoringPageDetailData';
import { useDetailRetryState } from '@/hooks/coloring/useDetailRetryState';
import { useColoringPageLifecycleDates } from '@/hooks/coloring/useColoringPageLifecycleDates';
import { useColoringPageMediumSelection } from '@/hooks/coloring/useColoringPageMediumSelection';
import { useColoringPageMysteryReveal } from '@/hooks/coloring/useColoringPageMysteryReveal';
import { useColoringPagePhotoManager } from '@/hooks/coloring/useColoringPagePhotoManager';
import { useColoringPageStatusAction } from '@/hooks/coloring/useColoringPageStatusAction';
import { useAppReady } from '@/hooks/useAppReady';
import { useAuth } from '@/hooks/useAuth';
import { usePageMetadata } from '@/hooks/usePageMetadata';
import { ErrorHandler } from '@/services/pocketbase/base/ErrorHandler';
import {
  getColoringBookDetailPath,
  getColoringDashboardReturnPath,
} from './coloringBookNavigation';

const COLORING_DASHBOARD_PATH = '/dashboard?craft=coloring';

const ColoringPageDetail = () => {
  const { bookId, pageId } = useParams<{ bookId: string; pageId: string }>();
  const location = useLocation();
  const fromNotes = location.state?.from === 'notes';
  const collectionReturn = useCollectionReturn(
    fromNotes ? '/notes' : '/collections',
    fromNotes ? 'notes' : 'collection'
  );
  const fromCollection = collectionsEnabled() && collectionReturn.path;
  const dashboardPath = getColoringDashboardReturnPath(
    new URLSearchParams(location.search).get('returnTo')
  );
  const { user } = useAuth();
  const {
    book,
    page,
    isLoading,
    error,
    retry,
    pagesError,
    pagesIsFetching,
    hasLoadedPages,
    retryPages,
    userTimezone,
    pagePhotoUrls,
    mediums,
    isMediumsLoading,
    previousPage,
    nextPage,
  } = useColoringPageDetailData({ bookId, pageId, userId: user?.id });
  const pageRetry = useDetailRetryState('coloring page', `${pageId}:${location.key}`);
  const pagesRetry = useDetailRetryState('page navigation', `${bookId}:${location.key}`);
  const progressRegionRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const focusProgressComposer = () => {
    const field = composerInputRef.current;
    field?.focus({ preventScroll: true });
    (field ?? progressRegionRef.current)?.scrollIntoView({ block: 'center', behavior: 'instant' });
  };
  const [photos, setPhotos] = useState<PhotoRequest | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [activePage, setActivePage] = useState(pageId);
  if (activePage !== pageId) {
    setActivePage(pageId);
    setPhotos(null);
    setEditOpen(false);
  }
  const [retryError, setRetryError] = useState<unknown>(null);
  const displayedError = error ?? (pageRetry.isRetrying ? retryError : null);
  const failure = displayedError ? ErrorHandler.handleError(displayedError) : null;
  const accessFailed = ErrorHandler.isAccessFailure(failure?.type);
  const retryPage = () => {
    setRetryError(error);
    void pageRetry.retry(retry);
  };
  const retryNavigation = () => {
    void pagesRetry.retry(retryPages);
  };

  // Dismiss splash on mount; page detail still uses in-app loading UI.
  useAppReady();
  usePageMetadata({
    title:
      page && book && !accessFailed
        ? `${page.revealedSubject.trim() || `Page ${page.pageNumber}`} in ${book.title || 'untitled coloring book'} | Organized Glitter`
        : isLoading
          ? 'Coloring page details | Organized Glitter'
          : failure && failure.type !== 'not_found'
            ? 'Coloring page unavailable | Organized Glitter'
            : 'Coloring page not found | Organized Glitter',
  });

  const commandExecutor = useColoringPageCommandExecutor();
  const statusAction = useColoringPageStatusAction(page, commandExecutor);
  const lifecycleDates = useColoringPageLifecycleDates(page, userTimezone, commandExecutor);
  const photoManager = useColoringPagePhotoManager(page, commandExecutor);
  const mediumSelection = useColoringPageMediumSelection(page, commandExecutor);
  const mysteryReveal = useColoringPageMysteryReveal(page, commandExecutor, userTimezone);

  if (isLoading && !pageRetry.isRetrying) {
    return (
      <MainLayout>
        <ColoringDetailRetryAnnouncements
          primary={pageRetry.announcement}
          secondary={pagesRetry.announcement}
          loadingText="Loading coloring page"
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

  if (!page || !book || accessFailed) {
    return (
      <MainLayout>
        <ColoringDetailRetryAnnouncements
          primary={pageRetry.announcement}
          secondary={pagesRetry.announcement}
        />
        <ColoringDetailUnavailable
          kind="page"
          error={displayedError}
          backPath={
            bookId ? getColoringBookDetailPath(bookId, dashboardPath) : COLORING_DASHBOARD_PATH
          }
          backLabel="Back to book"
          onRetry={retryPage}
          isRetrying={pageRetry.isRetrying}
        />
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <ColoringDetailRetryAnnouncements
        primary={pageRetry.announcement}
        secondary={pagesRetry.announcement}
      />
      <div className="palette-sticky-row detail-toolbar bg-background/85 sticky top-[var(--site-header-total-height)] z-20 backdrop-blur-md transition-colors duration-200">
        <ColoringPageNavigation
          book={book}
          previousPage={previousPage}
          nextPage={nextPage}
          returnTo={dashboardPath}
          onBackToCollection={fromCollection ? collectionReturn.back : undefined}
          onEdit={() => setEditOpen(true)}
          onLogProgress={focusProgressComposer}
        />
      </div>
      <section className="mx-auto max-w-[1200px] space-y-6 px-5 pb-16 lg:px-7 lg:pt-4 lg:pb-20">
        {failure && (
          <ColoringDetailRefreshNotice
            kind="page"
            retryable={failure.retryable}
            onRetry={retryPage}
            isRetrying={pageRetry.isRetrying}
          />
        )}

        {Boolean(pagesError) && (
          <ColoringDetailRefreshNotice
            kind="page"
            retryable={ErrorHandler.handleError(pagesError).retryable}
            message={
              hasLoadedPages
                ? 'Could not refresh page navigation. Showing the last loaded links.'
                : 'Could not load page navigation.'
            }
            onRetry={retryNavigation}
            isRetrying={pagesRetry.isRetrying || pagesIsFetching}
          />
        )}

        <div className="grid grid-cols-1 gap-y-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-14 lg:gap-y-6">
          <div className="order-2 lg:order-first lg:col-span-2">
            <ColoringPageDetailHeader book={book} page={page} returnTo={dashboardPath} />
          </div>
          <div className="order-1 -mx-5 min-w-0 lg:col-start-1 lg:row-start-2 lg:mx-0">
            <ColoringPagePhotoSection
              page={page}
              request={photos}
              onLogProgress={focusProgressComposer}
              onOpen={setPhotos}
              pagePhotoUrls={pagePhotoUrls}
              leadPhotoUrl={pagePhotoUrls[0]}
              disabled={photoManager.isPending}
              photoCropFile={photoManager.photoCropFile}
              isPhotoCropDialogOpen={photoManager.isPhotoCropDialogOpen}
              onPhotoUpload={photoManager.handlePhotoUpload}
              onPhotoCropDialogOpenChange={photoManager.handlePhotoCropDialogOpenChange}
              onPhotoCropComplete={photoManager.handlePhotoCropComplete}
              onPhotoUseOriginal={photoManager.handlePhotoUseOriginal}
              onSetMainPhoto={photoManager.setMainPhoto}
              onPhotoDelete={photoManager.deletePhoto}
            />
          </div>
          <ColoringPageCommandPanel
            key={page.id}
            page={page}
            book={book}
            userId={user?.id}
            mediums={mediums}
            isMediumsLoading={isMediumsLoading}
            userTimezone={userTimezone}
            statusAction={statusAction}
            lifecycleDates={lifecycleDates}
            mediumSelection={mediumSelection}
            mysteryReveal={mysteryReveal}
            returnTo={dashboardPath}
            editOpen={editOpen}
            onEditOpenChange={setEditOpen}
          />
          <div ref={progressRegionRef} className="order-5 min-w-0 lg:col-start-1 lg:row-start-3">
            <ColoringPageProgressNotes
              key={page.id}
              pageId={page.id}
              onChoosePhoto={noteId => setPhotos({ mode: 'choose', noteId })}
              composerInputRef={composerInputRef}
            />
          </div>
        </div>
      </section>
    </MainLayout>
  );
};

export default ColoringPageDetail;
