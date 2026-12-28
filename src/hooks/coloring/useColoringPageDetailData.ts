import { useEffect, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/queries/queryKeys';
import {
  ColoringService,
  type ColoringBookDTO,
  type ColoringPageDTO,
} from '@/services/pocketbase/coloring.service';
import { useColoringBook } from '@/hooks/queries/coloring/useColoringBook';
import { useColoringMediums } from '@/hooks/queries/coloring/useColoringMediums';
import { useColoringPage } from '@/hooks/queries/coloring/useColoringPage';
import { useColoringBookPages } from '@/hooks/queries/coloring/useColoringBookPages';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { ErrorHandler } from '@/services/pocketbase/base/ErrorHandler';
import type { ColoringMediumRecord } from '@/types/coloringMedium';

interface UseColoringPageDetailDataInput {
  bookId?: string;
  pageId?: string;
  userId?: string;
}

interface UseColoringPageDetailDataResult {
  book: ColoringBookDTO | undefined;
  page: ColoringPageDTO | undefined;
  isLoading: boolean;
  error: unknown;
  retry: () => Promise<boolean>;
  pagesError: unknown;
  pagesIsFetching: boolean;
  hasLoadedPages: boolean;
  retryPages: () => Promise<boolean>;
  userTimezone: string;
  pagePhotoUrls: string[];
  mediums: ColoringMediumRecord[];
  isMediumsLoading: boolean;
  previousPage: ColoringPageDTO | null;
  nextPage: ColoringPageDTO | null;
}

function selectDetailError(pageError: unknown, bookError: unknown, pagesError: unknown): unknown {
  const pageFailure = pageError ? ErrorHandler.handleError(pageError) : null;
  const bookFailure = bookError ? ErrorHandler.handleError(bookError) : null;
  const pagesFailure = pagesError ? ErrorHandler.handleError(pagesError) : null;
  if (ErrorHandler.isAccessFailure(pageFailure?.type)) return pageError;
  if (ErrorHandler.isAccessFailure(bookFailure?.type)) return bookError;
  if (ErrorHandler.isAccessFailure(pagesFailure?.type)) return pagesError;
  if (pageFailure?.retryable) return pageError;
  if (bookFailure?.retryable) return bookError;
  return pageError ?? bookError;
}

export function useColoringPageDetailData({
  bookId,
  pageId,
  userId,
}: UseColoringPageDetailDataInput): UseColoringPageDetailDataResult {
  const queryClient = useQueryClient();
  const userTimezone = useUserTimezone();
  const bookQuery = useColoringBook(bookId);
  const pageQuery = useColoringPage(pageId);
  const pagesQuery = useColoringBookPages(bookId);
  const mediumsQuery = useColoringMediums(userId);

  const loadedPage = pageQuery.data ?? undefined;
  const book = bookQuery.data;
  const isPageBookMismatch = Boolean(loadedPage && book && loadedPage.bookId !== book.id);
  const page = isPageBookMismatch ? undefined : loadedPage;
  const allPages = pagesQuery.data ?? [];
  const currentIndex = page ? allPages.findIndex(item => item.id === page.id) : -1;

  const previousPage = currentIndex > 0 ? allPages[currentIndex - 1] : null;
  const nextPage = currentIndex >= 0 ? (allPages[currentIndex + 1] ?? null) : null;
  const { dataUpdatedAt, isStale, isSuccess } = pagesQuery;

  useEffect(() => {
    if (!isSuccess || isStale) return;
    for (const neighbor of [previousPage, nextPage]) {
      if (!neighbor) continue;
      const key = queryKeys.coloring.pages.detail(neighbor.id);
      // Existing details own their result, including pending requests and denials.
      if (!queryClient.getQueryState(key)) {
        queryClient.setQueryData(key, neighbor, { updatedAt: dataUpdatedAt });
      }
    }
  }, [queryClient, previousPage, nextPage, dataUpdatedAt, isStale, isSuccess]);

  const pagePhotoUrls = useMemo(() => (page ? ColoringService.getPagePhotoUrls(page) : []), [page]);

  return {
    book,
    page,
    isLoading: pageQuery.isLoading || bookQuery.isLoading,
    error: isPageBookMismatch
      ? { type: 'not_found', message: 'Coloring page not found', retryable: false }
      : selectDetailError(pageQuery.error, bookQuery.error, pagesQuery.error),
    retry: async () => {
      const results = await Promise.all([
        ...(bookQuery.isError ? [bookQuery.refetch()] : []),
        ...(pageQuery.isError ? [pageQuery.refetch()] : []),
      ]);
      return results.every(result => !result.isError);
    },
    pagesError: pagesQuery.error,
    pagesIsFetching: pagesQuery.isFetching,
    hasLoadedPages: Boolean(pagesQuery.data),
    retryPages: async () => !(await pagesQuery.refetch()).isError,
    userTimezone,
    pagePhotoUrls,
    mediums: mediumsQuery.data?.items ?? [],
    isMediumsLoading: mediumsQuery.isLoading,
    previousPage,
    nextPage,
  };
}
