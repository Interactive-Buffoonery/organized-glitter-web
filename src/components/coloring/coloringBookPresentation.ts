import {
  COLORING_BOOK_FORMAT_OPTIONS,
  COLORING_BOOK_LANGUAGE_OPTIONS,
  optionLabel,
} from '@/constants/coloringBookMetadata';
import { formatDateOnlyForDisplay } from '@/utils/date/timezoneUtils';
import type { ColoringBookCardData } from './coloringBookCardTypes';

export const getColoringCompletedPages = (book: ColoringBookCardData): number =>
  Math.max(0, Math.min(book.completedPages ?? 0, book.totalPages));

export const getColoringPublisherLabel = (book: ColoringBookCardData): string =>
  book.publisherName?.trim() || book.series?.trim() || '';

export const getColoringBookFormatLabel = (book: Pick<ColoringBookCardData, 'bookFormat'>) =>
  optionLabel(COLORING_BOOK_FORMAT_OPTIONS, book.bookFormat) || 'No format';

export const getColoringBookMetadataLabel = (book: ColoringBookCardData): string =>
  [
    optionLabel(COLORING_BOOK_FORMAT_OPTIONS, book.bookFormat),
    book.publisherName || book.series,
    book.illustratorName,
  ]
    .filter(Boolean)
    .join(' · ');

export const getColoringBookLanguageLabel = (value?: string) =>
  optionLabel(COLORING_BOOK_LANGUAGE_OPTIONS, value);

export const formatColoringBookDate = (value?: string) => {
  if (!value) return '';
  return formatDateOnlyForDisplay(value) || new Date(value).toLocaleDateString();
};

export const getColoringActivityLabel = (book: ColoringBookCardData): string => {
  const value = book.lastActivityAt || book.updatedAt || book.createdAt;
  if (!value) return 'No activity yet';
  return new Date(value).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};
