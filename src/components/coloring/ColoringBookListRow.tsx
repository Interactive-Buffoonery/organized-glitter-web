import { cn } from '@/lib/utils';
import { LibraryArtworkPlaceholder } from '@/components/library/LibraryArtworkPlaceholder';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { Link, useLocation } from 'react-router-dom';
import { BookPages, BookStatus } from './ColoringBookDetails';
import { ColoringService } from '@/services/pocketbase/coloring.service';
import { getColoringBookDetailPath } from '@/pages/coloringBookNavigation';
import type { ColoringBookCardData } from './coloringBookCardTypes';
import { getColoringBookMetadataLabel, getColoringActivityLabel } from './coloringBookPresentation';

interface ColoringBookListRowProps {
  book: ColoringBookCardData;
  table?: boolean;
}

function ColoringBookListRow({ book, table = false }: ColoringBookListRowProps) {
  const location = useLocation();
  const coverUrl = ColoringService.getCoverThumbnailUrl(book);
  const returnTo = `${location.pathname}${location.search}`;

  return (
    <Link
      id={`library-item-book-row-${book.id}`}
      to={getColoringBookDetailPath(book.id, returnTo)}
      state={{ returnTo, fromLibrary: location.pathname === '/dashboard' }}
      role="listitem"
      className={cn(
        'text-card-foreground focus-visible:ring-ring group border-border bg-card hover:border-primary/20 flex w-full overflow-hidden rounded-xl border text-left transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none',
        !table && 'items-center gap-2 p-2 [--art-width:72px] lg:gap-3.5 lg:p-[7px] lg:pr-12'
      )}
    >
      <div
        className={cn(
          'bg-muted relative shrink-0 overflow-hidden',
          table ? 'min-h-24 w-24' : 'h-[72px] w-[72px] rounded-lg lg:h-[69px] lg:w-[92px]'
        )}
      >
        {coverUrl ? (
          <PrivateFileImage
            src={coverUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <LibraryArtworkPlaceholder kind="book" />
        )}
      </div>

      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col justify-center gap-1 text-xs',
          table
            ? 'p-2 sm:flex-row sm:items-center sm:gap-3 sm:p-3'
            : 'lg:flex-row lg:items-center lg:gap-3.5 lg:text-sm'
        )}
      >
        <div className="min-w-0 space-y-1 sm:flex-1">
          <h3 className="group-hover:text-link line-clamp-2 text-sm leading-tight font-semibold wrap-anywhere transition-colors duration-200 lg:line-clamp-1 lg:text-[15px]">
            {book.title}
          </h3>
          <p className="text-muted-foreground truncate lg:text-[13px]">
            {getColoringBookMetadataLabel(book) || 'No publisher'}
          </p>
          {table && (
            <>
              <BookPages book={book} />
              <p className="text-muted-foreground">{getColoringActivityLabel(book)}</p>
            </>
          )}
        </div>
        {!table && (
          <div className="lg:w-40">
            <BookPages book={book} />
          </div>
        )}
        <div className="lg:w-28">
          <BookStatus status={book.status} />
        </div>
      </div>
    </Link>
  );
}

export default ColoringBookListRow;
