import { Link } from 'react-router-dom';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { cn } from '@/lib/utils';
import { getColoringPageDetailPath } from '@/pages/coloringBookNavigation';
import { ColoringService, type ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import StatusDot from '@/components/shared/StatusDot';
import { COLORING_PAGE_STATUS_DOT } from '@/utils/statusColors';
import { getColoringPageStatusAriaLabel } from './coloringPagePresentation';

interface ContactSheetCellProps {
  bookId: string;
  page: ColoringPageDTO;
  returnTo: string;
  isMysteryBook?: boolean;
  latestPhoto?: string;
  featured?: boolean;
  id?: string;
  onOpenPage?: (pageId: string) => void;
  gridView?: { filter: string; expanded: boolean };
}

export function ContactSheetCell({
  bookId,
  page,
  returnTo,
  isMysteryBook = false,
  latestPhoto,
  featured = false,
  id,
  gridView,
  onOpenPage,
}: ContactSheetCellProps) {
  const hidden = isMysteryBook && !page.revealedSubject?.trim();
  const photo = hidden
    ? undefined
    : ColoringService.getPagePhotoUrls(page, '480x600f')[0] || latestPhoto;
  return (
    <Link
      id={id}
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
        featured ? 'flex min-w-0 items-center gap-2.5' : 'block min-w-11 scroll-mt-24'
      )}
      aria-label={`${featured ? 'View' : 'Open'} page ${page.pageNumber}. ${page.revealedSubject ? `${page.revealedSubject}. ` : ''}${getColoringPageStatusAriaLabel(page.status)}${hidden ? '. Mystery unrevealed.' : ''}`}
    >
      <span
        className={cn(
          'border-border/60 bg-card relative block aspect-[3/4] min-h-11 overflow-hidden rounded-lg border',
          featured && 'w-9 shrink-0'
        )}
      >
        {photo ? (
          <PrivateFileImage src={photo} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <span
            className={cn(
              'text-muted-foreground font-handwritten absolute inset-0 grid place-items-center',
              featured ? 'text-xl' : 'text-3xl'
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
        {!featured && (
          <StatusDot
            dotClassName={
              page.status === 'not_started'
                ? 'border-muted-foreground bg-card border'
                : COLORING_PAGE_STATUS_DOT[page.status]
            }
            className="ring-card absolute top-2 right-2 ring-2"
          />
        )}
      </span>
      {featured && <span className="text-sm font-semibold">Page {page.pageNumber}</span>}
    </Link>
  );
}
