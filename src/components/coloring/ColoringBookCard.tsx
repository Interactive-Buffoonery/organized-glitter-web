import { LibraryArtworkPlaceholder } from '@/components/library/LibraryArtworkPlaceholder';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { Link, useLocation } from 'react-router-dom';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { BookPages, BookStatus } from './ColoringBookDetails';
import { cn } from '@/lib/utils';
import { ColoringService } from '@/services/pocketbase/coloring.service';
import { getColoringBookDetailPath } from '@/pages/coloringBookNavigation';
import type { ColoringBookCardData } from './coloringBookCardTypes';
import { getColoringBookMetadataLabel } from './coloringBookPresentation';

export type { ColoringBookCardData } from './coloringBookCardTypes';

interface ColoringBookCardProps {
  book: ColoringBookCardData;
  compactColumns?: number;
  skipImageLoading?: boolean;
}

export function ColoringBookCard({
  book,
  compactColumns,
  skipImageLoading = false,
}: ColoringBookCardProps) {
  const location = useLocation();
  const coverUrl = ColoringService.getCoverImageUrl(book, '960x1200f');
  const returnTo = `${location.pathname}${location.search}`;

  return (
    <Link
      id={`library-item-book-card-${book.id}`}
      to={getColoringBookDetailPath(book.id, returnTo)}
      state={{ returnTo, fromLibrary: location.pathname === '/dashboard' }}
      className={cn(
        'glow-hover text-card-foreground focus-visible:ring-ring group bg-card hover:border-primary/20 flex w-full cursor-pointer flex-col overflow-hidden rounded-xl border text-left shadow-sm transition-all duration-300 ease-out hover:-translate-y-1 focus-visible:ring-2 focus-visible:outline-none'
      )}
    >
      <div className="relative w-full">
        <AspectRatio ratio={compactColumns ? 1 : 4 / 3}>
          {coverUrl ? (
            <PrivateFileImage
              src={coverUrl}
              alt={book.title}
              loading={skipImageLoading ? 'eager' : 'lazy'}
              decoding="async"
              className={
                compactColumns ? 'bg-muted size-full object-contain' : 'size-full object-cover'
              }
            />
          ) : (
            <LibraryArtworkPlaceholder kind="book" />
          )}
        </AspectRatio>

        {book.isMystery && (
          <span
            className={cn(
              'bg-secondary text-secondary-foreground absolute top-2 left-2 inline-flex items-center rounded-full px-2 py-1 text-[11px] font-medium shadow-sm backdrop-blur-sm',
              compactColumns && compactColumns > 2 && 'sr-only'
            )}
          >
            Mystery
          </span>
        )}
      </div>

      <div
        className={cn(
          '@container flex w-full min-w-0 flex-1 flex-col',
          compactColumns ? 'gap-1 px-1.5 py-2 @max-[90px]:px-0.75' : 'gap-2 p-3'
        )}
      >
        <h3
          className={cn(
            'group-hover:text-link leading-tight font-semibold wrap-anywhere transition-colors duration-200',
            compactColumns
              ? 'line-clamp-2 min-h-[2lh] text-[13px] @max-[90px]:text-xs'
              : 'text-[15px]'
          )}
        >
          {book.title}
        </h3>
        {(!compactColumns || compactColumns <= 2) && (
          <p className="text-muted-foreground truncate text-xs">
            {getColoringBookMetadataLabel(book)}
          </p>
        )}
        <div className="mt-auto flex min-h-[46px] flex-col gap-1 text-xs wrap-anywhere @max-[90px]:text-[11px]">
          <BookStatus status={book.status} />
          <BookPages book={book} />
        </div>
      </div>
    </Link>
  );
}
