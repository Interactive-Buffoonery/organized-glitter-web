import { libraryRowFocus } from '@/components/library/libraryRowFocus';
import { cn } from '@/lib/utils';
import { LibraryArtworkPlaceholder } from '@/components/library/LibraryArtworkPlaceholder';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { Link, useLocation } from 'react-router-dom';
import { BookPages, BookStatus } from './ColoringBookDetails';
import { ColoringService } from '@/services/pocketbase/coloring.service';
import { getColoringBookDetailPath } from '@/pages/coloringBookNavigation';
import type { ColoringBookCardData } from './coloringBookCardTypes';
import {
  getColoringBookMetadataLabel,
  getColoringActivityLabel,
  getColoringBookFormatLabel,
} from './coloringBookPresentation';

export const bookTableColumns =
  'grid grid-cols-[minmax(0,1fr)_2.75rem_5.25rem] items-center text-center max-[360px]:grid-cols-[minmax(0,1fr)_2.5rem_4rem] sm:grid-cols-[minmax(0,1fr)_6rem_8rem]';

interface ColoringBookListRowProps {
  book: ColoringBookCardData;
  table?: boolean;
}

function ColoringBookListRow({ book, table = false }: ColoringBookListRowProps) {
  const location = useLocation();
  const coverUrl = ColoringService.getCoverThumbnailUrl(book);
  const returnTo = `${location.pathname}${location.search}`;

  return (
    <div role="listitem">
      <Link
        {...libraryRowFocus}
        id={`library-item-book-row-${book.id}`}
        to={getColoringBookDetailPath(book.id, returnTo)}
        state={{ returnTo, fromLibrary: location.pathname === '/dashboard' }}
        className={cn(
          'text-card-foreground focus-visible:ring-ring group bg-card flex w-full overflow-hidden text-left transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none',
          table
            ? 'items-center gap-2 py-3 pr-11! pl-2 [--art-width:36px]'
            : 'border-border hover:border-primary/20 items-center gap-2 rounded-xl border p-2 [--art-width:72px] lg:gap-3.5 lg:p-[7px] lg:pr-12'
        )}
      >
        <div
          className={cn(
            'bg-muted relative shrink-0 overflow-hidden',
            table ? 'h-12 w-9 rounded' : 'h-[72px] w-[72px] rounded-lg lg:h-[69px] lg:w-[92px]'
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

        {table ? (
          <div className={cn(bookTableColumns, 'library-table-data min-w-0 flex-1 text-xs')}>
            <div className="min-w-0 space-y-1 pr-1 text-left wrap-anywhere">
              <h3 className="group-hover:text-link text-sm leading-tight font-semibold max-[360px]:text-[13px]">
                {book.title}
              </h3>
              <p>
                <BookStatus status={book.status} />
                {book.bookFormat && (
                  <span className="text-muted-foreground">
                    , {getColoringBookFormatLabel(book)}
                  </span>
                )}
              </p>
            </div>
            <BookPages book={book} compact />
            <p className="text-muted-foreground tabular-nums">
              <span className="sr-only">Last activity: </span>
              {getColoringActivityLabel(book)}
            </p>
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 text-xs lg:flex-row lg:items-center lg:gap-3.5 lg:text-sm">
            <div className="min-w-0 space-y-1 sm:flex-1">
              <h3 className="group-hover:text-link line-clamp-2 text-sm leading-tight font-semibold wrap-anywhere transition-colors duration-200 lg:line-clamp-1 lg:text-[15px]">
                {book.title}
              </h3>
              <p className="text-muted-foreground truncate lg:text-[13px]">
                {getColoringBookMetadataLabel(book) || 'No publisher'}
              </p>
            </div>
            <div className="lg:w-40">
              <BookPages book={book} />
            </div>
            <div className="lg:w-28">
              <BookStatus status={book.status} />
            </div>
          </div>
        )}
      </Link>
    </div>
  );
}

export default ColoringBookListRow;
