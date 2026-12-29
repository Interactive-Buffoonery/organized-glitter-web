import { Check, Layers } from 'lucide-react';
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
  collections?: string[];
  square?: boolean;
  id?: string;
  onFocus?: (id: string) => void;
  onOpenPage?: (pageId: string) => void;
  selection?: { checked: boolean; toggle: () => void };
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
  collections,
  square = false,
  id,
  selection,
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
  const className = cn(
    'focus-visible:ring-ring rounded-lg focus-visible:ring-2 focus-visible:outline-none',
    featured
      ? 'flex min-w-0 items-center gap-2.5'
      : list
        ? 'flex min-h-14 scroll-mt-36 items-center gap-2 rounded-none py-1 text-sm'
        : 'block min-w-11 scroll-mt-36'
  );
  const collectionNames = collections?.join(', ');
  const membership = collectionNames && (
    <span
      title={collectionNames}
      className={cn(
        'inline-flex items-center gap-1 text-xs',
        list
          ? 'text-muted-foreground max-w-[32%] min-w-0'
          : 'bg-background text-muted-foreground absolute right-1 bottom-1 rounded p-0.5',
        !list && square && 'right-0 bottom-0 p-px [&_svg]:size-3'
      )}
    >
      <Layers aria-hidden className="size-3.5 shrink-0" />
      {list && <span className="hidden truncate sm:inline">{collectionNames}</span>}
    </span>
  );
  const label = `page ${page.pageNumber}. ${page.revealedSubject ? `${page.revealedSubject}. ` : ''}${getColoringPageStatusAriaLabel(page.status)}${unrevealed ? '. Mystery unrevealed.' : ''}${collectionNames ? '. Collections: ' + collectionNames : ''}`;
  const content = (
    <>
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
          {membership}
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
                featured ? 'text-xl' : 'pt-1 font-sans text-lg font-bold tabular-nums sm:text-2xl',
                selection && square && 'items-end pb-0.5 text-sm sm:items-center sm:pt-4 sm:pb-0',
                membership && square && 'pr-3'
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
          {membership}
        </span>
      )}
      {featured && <span className="text-sm font-semibold">Page {page.pageNumber}</span>}
    </>
  );
  if (selection) {
    return (
      <button
        type="button"
        id={id}
        onFocus={event => onFocus?.(event.currentTarget.id)}
        className={cn(
          className,
          'relative scroll-mt-56 scroll-mb-[calc(var(--bottom-nav-total-height)+6rem)] text-left focus-visible:ring-offset-2',
          list && 'w-full rounded-lg px-2',
          selection.checked && 'ring-primary bg-secondary ring-2'
        )}
        aria-label={`Select ${label}`}
        role="checkbox"
        aria-checked={selection.checked}
        onClick={selection.toggle}
      >
        <span
          aria-hidden
          className={cn(
            'border-primary grid size-5 shrink-0 place-items-center rounded-[4px] border',
            !list && 'absolute top-1 left-1 z-1',
            selection.checked ? 'bg-primary text-primary-foreground' : 'bg-background'
          )}
        >
          {selection.checked && <Check className="size-4" />}
        </span>
        {content}
      </button>
    );
  }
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
      className={className}
      aria-label={`${featured ? 'View' : 'Open'} ${label}`}
    >
      {content}
    </Link>
  );
}
