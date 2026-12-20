import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ColoringBookDTO, ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import {
  getColoringBookDetailPath,
  getColoringPageDetailPath,
} from '@/pages/coloringBookNavigation';

export function ColoringPageNavigation({
  book,
  previousPage,
  nextPage,
  returnTo,
  onBackToCollection,
  onEdit,
  onLogProgress,
}: {
  book: ColoringBookDTO;
  previousPage: ColoringPageDTO | null;
  nextPage: ColoringPageDTO | null;
  returnTo: string;
  onBackToCollection?: () => void;
  onEdit: () => void;
  onLogProgress: () => void;
}) {
  const { state } = useLocation();
  const adjacentState = onBackToCollection
    ? { ...state, collectionHistory: false }
    : { bookGrid: state?.bookGrid };
  return (
    <nav
      aria-label="Coloring page"
      className="mx-auto flex max-w-[1200px] items-center justify-between gap-1 px-4 py-3 lg:px-7"
    >
      {onBackToCollection ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 min-w-11 shrink max-[480px]:size-11 max-[480px]:p-0"
          onClick={onBackToCollection}
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden />
          <span className="truncate max-[480px]:sr-only">
            {state?.from === 'notes' ? 'Back to Notes' : 'Back to collections'}
          </span>
        </Button>
      ) : (
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="min-h-11 min-w-11 shrink max-[480px]:size-11 max-[480px]:p-0"
        >
          <Link
            to={getColoringBookDetailPath(book.id, returnTo)}
            state={{ bookGrid: state?.bookGrid }}
          >
            <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate max-[480px]:sr-only">Back to {book.title}</span>
          </Link>
        </Button>
      )}
      <div className="flex shrink-0 items-center">
        {(
          [
            ['Previous', previousPage, ChevronLeft],
            ['Next', nextPage, ChevronRight],
          ] as const
        ).map(([label, page, Icon]) =>
          page ? (
            <Button key={label} asChild variant="ghost" size="icon-touch">
              <Link
                to={getColoringPageDetailPath(book.id, page.id, returnTo)}
                state={adjacentState}
                aria-label={`${label} coloring page, page ${page.pageNumber}`}
              >
                <Icon className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button
              key={label}
              type="button"
              variant="ghost"
              size="icon-touch"
              disabled
              aria-label={`${label} coloring page`}
            >
              <Icon className="size-4" aria-hidden="true" />
            </Button>
          )
        )}
        <Button
          type="button"
          size="sm"
          className="min-h-11 max-[360px]:px-2 sm:mx-1.5"
          onClick={onLogProgress}
        >
          Log progress
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 min-w-11 px-2"
          onClick={onEdit}
        >
          Edit
        </Button>
      </div>
    </nav>
  );
}

export function ColoringPageDetailHeader({
  book,
  page,
  returnTo = '/dashboard?craft=coloring',
}: {
  book: ColoringBookDTO;
  page: ColoringPageDTO;
  returnTo?: string;
}) {
  const { state } = useLocation();
  return (
    <header className="min-w-0 space-y-2">
      <h1 className="font-handwritten text-foreground m-0 text-3xl leading-[1.05] tracking-tight break-words md:text-4xl">
        {page.revealedSubject.trim() || `Page ${page.pageNumber}`}
      </h1>
      <p className="text-muted-foreground flex flex-wrap items-center gap-x-1.5 text-sm [overflow-wrap:anywhere]">
        <Link
          to={getColoringBookDetailPath(book.id, returnTo)}
          state={{ bookGrid: state?.bookGrid }}
          className="text-foreground decoration-primary/50 inline-flex min-h-11 min-w-0 items-center font-semibold underline decoration-2 underline-offset-4"
        >
          {book.title}
        </Link>
        {book.illustratorName && (
          <>
            <span aria-hidden="true">·</span>
            <span>{book.illustratorName}</span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span>
          {page.pageNumber} of {book.totalPages}
        </span>
      </p>
    </header>
  );
}
