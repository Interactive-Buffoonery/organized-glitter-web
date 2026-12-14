import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { COLORING_BOOK_STATUS_DOT, getColoringBookStatusLabel } from '@/utils/statusColors';
import { ColoringService } from '@/services/pocketbase/coloring.service';
import { getColoringBookDetailPath } from '@/pages/coloringBookNavigation';
import type { ColoringBookCardData } from './coloringBookCardTypes';
import { StatusPill } from '@/components/shared/StatusPill';
import {
  getColoringBookMetadataLabel,
  getColoringCompletedPages,
} from './coloringBookPresentation';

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
  const coverUrl = book.coverImage ? ColoringService.getCoverImageUrl(book) : '';
  const pct = book.completionPercentage ?? 0;
  const statusLabel = getColoringBookStatusLabel(book.status);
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
            <div className="feat-paper flex size-full items-center justify-center">
              <BookOpen className="text-muted-foreground/60 size-10" aria-hidden />
            </div>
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

      <div className={cn('w-full min-w-0', compactColumns ? 'px-1.5 py-2' : 'p-3')}>
        <div className={compactColumns ? 'space-y-1' : 'space-y-2'}>
          <div className={cn('flex items-start', !compactColumns && 'min-h-9')}>
            <h3
              className={cn(
                'group-hover:text-link leading-tight font-semibold transition-colors duration-200',
                compactColumns ? 'line-clamp-2 text-[13px] wrap-anywhere' : 'text-sm wrap-anywhere'
              )}
            >
              {book.title}
            </h3>
          </div>

          {(!compactColumns || compactColumns <= 2) && (
            <p className="text-muted-foreground h-5 truncate text-xs leading-5">
              {getColoringBookMetadataLabel(book) || ' '}
            </p>
          )}

          <div className="flex items-center gap-2">
            <Progress
              value={pct}
              className="h-1 flex-1"
              aria-label={`Completion for ${book.title}`}
            />
          </div>
          <div
            className={
              compactColumns ? 'sr-only' : 'flex flex-wrap items-center justify-between gap-2'
            }
          >
            <StatusPill label={statusLabel} dotClassName={COLORING_BOOK_STATUS_DOT[book.status]} />
            <span className="text-muted-foreground text-xs tabular-nums">
              {getColoringCompletedPages(book)} of {book.totalPages}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
