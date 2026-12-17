import { LibraryArtworkPlaceholder } from '@/components/library/LibraryArtworkPlaceholder';
import { LibraryMenu } from '@/components/library/LibraryMenu';
import { LibraryRow } from '@/components/library/LibraryRow';
import { StatusPill } from '@/components/shared/StatusPill';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BookPages } from './ColoringBookDetails';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { ColoringService } from '@/services/pocketbase/coloring.service';
import { COLORING_BOOK_STATUS_DOT, getColoringBookStatusLabel } from '@/utils/statusColors';
import type { ColoringSortDirection, ColoringSortField } from '@/contexts/ColoringFilterContext';
import { getColoringBookDetailPath } from '@/pages/coloringBookNavigation';
import type { ColoringBookCardData } from './coloringBookCardTypes';
import ColoringBookListRow, { bookTableColumns } from './ColoringBookListRow';
import {
  getColoringActivityLabel,
  getColoringBookFormatLabel,
  getColoringPublisherLabel,
} from './coloringBookPresentation';

interface ColoringBooksTableProps {
  books: ColoringBookCardData[];
  hasPublisher?: boolean;
  hasFormat?: boolean;
  sortField: ColoringSortField;
  sortDirection: ColoringSortDirection;
  onSort: (sortField: ColoringSortField, sortDirection: ColoringSortDirection) => void;
}

interface ColoringTableColumn {
  id: string;
  label: string;
  className?: string;
  headerClassName?: string;
  sortField?: ColoringSortField;
}

const TABLE_COLUMNS: readonly ColoringTableColumn[] = [
  { id: 'cover', label: 'Cover', className: 'w-16' },
  { id: 'title', label: 'Book', sortField: 'title', className: 'min-w-[12rem] xl:min-w-[16rem]' },
  { id: 'status', label: 'Status', className: 'w-28', headerClassName: 'text-center' },
  { id: 'format', label: 'Format', className: 'hidden w-24 xl:table-cell' },
  {
    id: 'publisher',
    label: 'Publisher',
    sortField: 'publisher',
    className: 'hidden w-36 xl:table-cell',
  },
  { id: 'completion', label: 'Pages', sortField: 'completion', className: 'w-24' },
  { id: 'activity', label: 'Last activity', sortField: 'last_activity', className: 'w-32' },
];

const SortIndicator = ({
  active,
  direction,
}: {
  active: boolean;
  direction: ColoringSortDirection;
}) => {
  if (!active) return <ArrowUpDown className="text-muted-foreground size-4" aria-hidden />;
  if (direction === 'asc') return <ArrowUp className="size-4" aria-hidden />;
  return <ArrowDown className="size-4" aria-hidden />;
};

function ColoringBooksTableComponent({
  books,
  hasPublisher,
  hasFormat,
  sortField,
  sortDirection,
  onSort,
}: ColoringBooksTableProps) {
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;
  const showPublisher = hasPublisher || books.some(book => getColoringPublisherLabel(book));
  const showFormat = hasFormat || books.some(book => book.bookFormat);
  const columns = TABLE_COLUMNS.filter(
    column => (column.id !== 'publisher' || showPublisher) && (column.id !== 'format' || showFormat)
  );
  const renderSortableHeader = (column: ColoringTableColumn) => {
    if (!column.sortField) return <span className="text-sm font-medium">{column.label}</span>;

    const active = sortField === column.sortField;
    const nextDirection: ColoringSortDirection = active && sortDirection === 'asc' ? 'desc' : 'asc';

    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={cn(
          '-ml-3 h-8 px-3 text-sm font-medium',
          column.headerClassName === 'text-center' && 'mx-auto'
        )}
        onClick={() => onSort(column.sortField!, nextDirection)}
      >
        <span>{column.label}</span>
        <SortIndicator active={active} direction={sortDirection} />
      </Button>
    );
  };

  const stickyHeadClass = 'sticky top-0 z-10 bg-card shadow-[0_1px_0_0_hsl(var(--border))]';

  return (
    <>
      <div className="bg-card overflow-hidden rounded-xl border lg:hidden">
        <div
          className={cn(
            bookTableColumns,
            'bg-muted/50 border-b pr-11 pl-[3.25rem] text-xs font-semibold'
          )}
        >
          <button
            type="button"
            className="flex min-h-11 items-center gap-1"
            onClick={() =>
              onSort('title', sortField === 'title' && sortDirection === 'asc' ? 'desc' : 'asc')
            }
          >
            Book <SortIndicator active={sortField === 'title'} direction={sortDirection} />
          </button>
          <span>Pages</span>
          <span>Last activity</span>
        </div>
        <div
          role="list"
          aria-label="Coloring books"
          className="divide-y [&>.library-hold]:rounded-none"
        >
          {books.map(book => (
            <LibraryRow key={book.id} item={{ kind: 'book', data: book }}>
              <ColoringBookListRow book={book} table />
            </LibraryRow>
          ))}
        </div>
      </div>

      <div className="bg-card hidden overflow-x-auto rounded-xl border lg:block">
        <table className="w-full table-auto caption-bottom text-sm">
          <TableHeader>
            <TableRow>
              {columns.map(column => (
                <TableHead
                  key={column.id}
                  aria-sort={
                    column.sortField && sortField === column.sortField
                      ? sortDirection === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : undefined
                  }
                  className={cn(stickyHeadClass, column.className, column.headerClassName)}
                >
                  {renderSortableHeader(column)}
                </TableHead>
              ))}
              <TableHead className="bg-card sticky top-0 right-0 z-20 w-14 shadow-[-1px_0_var(--color-border)]">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {books.map(book => {
              const coverUrl = ColoringService.getCoverThumbnailUrl(book);
              return (
                <TableRow key={book.id} className="cursor-pointer">
                  <TableCell>
                    <Link
                      id={`library-item-book-table-cover-${book.id}`}
                      to={getColoringBookDetailPath(book.id, returnTo)}
                      state={{ returnTo, fromLibrary: location.pathname === '/dashboard' }}
                      aria-label={`Open coloring book ${book.title}`}
                      className="bg-muted focus-visible:ring-ring block h-12 w-10 overflow-hidden rounded-md focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {coverUrl ? (
                        <PrivateFileImage
                          src={coverUrl}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      ) : (
                        <LibraryArtworkPlaceholder kind="book" />
                      )}
                    </Link>
                  </TableCell>
                  <TableCell className="wrap-anywhere whitespace-normal">
                    <Link
                      id={`library-item-book-table-title-${book.id}`}
                      to={getColoringBookDetailPath(book.id, returnTo)}
                      state={{ returnTo, fromLibrary: location.pathname === '/dashboard' }}
                      className="focus-visible:ring-ring block focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <span className="font-semibold wrap-anywhere">{book.title}</span>
                      {(book.bookFormat || getColoringPublisherLabel(book)) && (
                        <span className="text-muted-foreground mt-0.5 block text-xs xl:hidden">
                          {[
                            book.bookFormat && getColoringBookFormatLabel(book),
                            getColoringPublisherLabel(book),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                      {book.illustratorName && (
                        <span className="text-muted-foreground mt-0.5 line-clamp-1 block text-xs">
                          Illustrated by {book.illustratorName}
                        </span>
                      )}
                    </Link>
                  </TableCell>
                  <TableCell className="text-center">
                    <StatusPill
                      label={getColoringBookStatusLabel(book.status)}
                      dotClassName={COLORING_BOOK_STATUS_DOT[book.status]}
                    />
                  </TableCell>
                  {showFormat && (
                    <TableCell className="hidden xl:table-cell">
                      {book.bookFormat ? (
                        getColoringBookFormatLabel(book)
                      ) : (
                        <span className="text-muted-foreground">–</span>
                      )}
                    </TableCell>
                  )}
                  {showPublisher && (
                    <TableCell className="hidden wrap-anywhere whitespace-normal xl:table-cell">
                      {getColoringPublisherLabel(book) || (
                        <span className="text-muted-foreground">–</span>
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    <BookPages book={book} compact barClassName="h-1.5" />
                  </TableCell>
                  <TableCell className="text-xs tabular-nums">
                    {getColoringActivityLabel(book)}
                    {book.activity && (
                      <div className="text-muted-foreground">
                        Page {book.activity.pageNumber} · {book.activity.kind}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="bg-card sticky right-0 shadow-[-1px_0_var(--color-border)]">
                    <LibraryMenu item={{ kind: 'book', data: book }} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </table>
      </div>
    </>
  );
}

const MemoizedColoringBooksTable = React.memo(ColoringBooksTableComponent);

export default MemoizedColoringBooksTable;
