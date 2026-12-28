import { Link } from 'react-router-dom';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { cn } from '@/lib/utils';
import { getColoringPageDetailPath } from '@/pages/coloringBookNavigation';
import { ColoringService, type ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import StatusDot from '@/components/shared/StatusDot';
import { COLORING_PAGE_STATUS_DOT, getColoringPageStatusLabel } from '@/utils/statusColors';
import { getColoringPageStatusAriaLabel } from './coloringPagePresentation';

interface ContactSheetCellProps {
  bookId: string;
  page: ColoringPageDTO;
  returnTo: string;
  isMysteryBook?: boolean;
  latestPhoto?: string;
  featured?: boolean;
  list?: boolean;
  square?: boolean;
  id?: string;
  onFocus?: (id: string) => void;
  onOpenPage?: (pageId: string) => void;
  gridView?: { filter: string };
}

export function ContactSheetCell({
  bookId,
  page,
  returnTo,
  isMysteryBook = false,
  latestPhoto,
  featured = false,
  list = false,
  square = false,
  id,
  gridView,
  onOpenPage,
  onFocus,
}: ContactSheetCellProps) {
  const unrevealed = isMysteryBook && !page.revealedSubject?.trim();
  const photo = ColoringService.getPagePhotoUrls(page, '480x600f')[0] || latestPhoto;
  const dot = (
    <StatusDot
      dotClassName={
        page.status === 'not_started'
          ? 'border-muted-foreground bg-card border'
          : COLORING_PAGE_STATUS_DOT[page.status]
      }
      className={
        list
          ? 'ml-auto'
          : 'ring-card absolute top-1 right-1 size-2 ring-1 sm:top-2 sm:right-2 sm:size-2.5'
      }
    />
  );
  return (
    <Link
      id={id}
      onFocus={event => onFocus?.(event.currentTarget.id)}
      onClick={event => {
        if (
          event.button === 0 &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.shiftKey &&
          !event.altKey
        ) {
          onOpenPage?.(page.id);
        }
      }}
      state={gridView ? { bookGrid: { ...gridView, pageId: page.id } } : undefined}
      to={getColoringPageDetailPath(bookId, page.id, returnTo)}
      className={cn(
        'focus-visible:ring-ring rounded-lg focus-visible:ring-2 focus-visible:outline-none',
        featured
          ? 'flex min-w-0 items-center gap-2.5'
          : list
            ? 'flex min-h-14 scroll-mt-36 items-center gap-2 rounded-none py-1 text-sm'
            : 'block min-w-11 scroll-mt-36'
      )}
      aria-label={`${featured ? 'View' : 'Open'} page ${page.pageNumber}. ${page.revealedSubject ? `${page.revealedSubject}. ` : ''}${getColoringPageStatusAriaLabel(page.status)}${unrevealed ? '. Mystery unrevealed.' : ''}`}
    >
      {list ? (
        <>
          <span className="shrink-0 text-base font-semibold">Page {page.pageNumber}</span>
          {photo && (
            <PrivateFileImage
              src={photo}
              alt=""
              loading="lazy"
              className="h-11 w-9 rounded-md object-cover"
            />
          )}
          {dot}
          <span>{getColoringPageStatusLabel(page.status)}</span>
        </>
      ) : (
        <span
          className={cn(
            'border-border/60 bg-card relative block aspect-[3/4] min-h-11 overflow-hidden rounded-lg border',
            featured && 'w-9 shrink-0',
            square && 'aspect-square'
          )}
        >
          {photo ? (
            <PrivateFileImage
              src={photo}
              alt=""
              className="size-full object-cover"
              loading="lazy"
            />
          ) : (
            <span
              className={cn(
                'text-muted-foreground font-handwritten absolute inset-0 grid place-items-center',
                featured ? 'text-xl' : 'pt-1 font-sans text-lg font-bold tabular-nums sm:text-2xl'
              )}
            >
              {page.pageNumber}
            </span>
          )}
          {photo && !featured && (
            <span className="bg-background/90 text-foreground absolute bottom-1 left-1 rounded px-1 py-0.5 text-xs font-semibold">
              {page.pageNumber}
            </span>
          )}
          {!featured && dot}
        </span>
      )}
      {featured && <span className="text-sm font-semibold">Page {page.pageNumber}</span>}
    </Link>
  );
}
