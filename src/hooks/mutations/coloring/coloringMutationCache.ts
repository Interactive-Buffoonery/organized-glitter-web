import type { QueryClient, QueryFilters } from '@tanstack/react-query';
import type { ListResult } from 'pocketbase';

import {
  applyColoringPageOptimisticPatch,
  type ColoringPageCommandEffects,
} from '@/features/coloring-progress/coloringProgressCommands';
import { runPostWriteEffect } from '@/hooks/mutations/runPostWriteEffect';
import { queryKeys } from '@/hooks/queries/queryKeys';
import type {
  ColoringBookDTO,
  ColoringPageDTO,
  ColoringPagesListOptions,
  SaveBookWithTagsResult,
  UpdateColoringPageInput,
} from '@/services/pocketbase/coloring.service';
import { createLogger } from '@/utils/logger';

const logger = createLogger('coloringMutationCache');

const settleInvalidations = async (
  queryClient: QueryClient,
  keys: readonly (readonly unknown[])[],
  label: string,
  errorField: 'error' | 'reason' = 'error'
): Promise<void> => {
  const results = await Promise.allSettled(
    keys.map(async queryKey => queryClient.invalidateQueries({ queryKey }))
  );
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      logger.error(label, { index, [errorField]: result.reason });
    }
  });
};

const deferInvalidations = (
  queryClient: QueryClient,
  keys: readonly (readonly unknown[])[],
  label: string
): void => {
  void Promise.resolve().then(() => settleInvalidations(queryClient, keys, label));
};

export const getCachedColoringBook = (queryClient: QueryClient, bookId: string) =>
  queryClient.getQueryData<ColoringBookDTO>(queryKeys.coloring.books.detail(bookId));

// The edit form saves the full tag list it starts from, so caching tags that may be wrong
// would delete the real ones on the next edit. When the tags are unsure, keep the last loaded
// tags and revision with the saved fields: the server refuses an edit made from the older
// revision.
const mergeSavedBook = (
  cached: ColoringBookDTO,
  { book, tagSyncError, tagsUnconfirmed }: SaveBookWithTagsResult
): ColoringBookDTO => {
  if ((cached.revision ?? 0) > (book.revision ?? 0)) return cached;
  return tagSyncError || tagsUnconfirmed
    ? { ...cached, ...book, tags: cached.tags, revision: cached.revision }
    : { ...cached, ...book };
};

const cacheSavedBook = (queryClient: QueryClient, result: SaveBookWithTagsResult): void => {
  const { book, tagSyncError, tagsUnconfirmed } = result;
  // A Library card sends its own revision when its status changes, so an old one is refused.
  queryClient.setQueriesData<ListResult<ColoringBookDTO>>(
    { queryKey: queryKeys.coloring.books.lists() },
    list =>
      list?.items?.some(item => item.id === book.id)
        ? {
            ...list,
            items: list.items.map(item =>
              item.id === book.id ? mergeSavedBook(item, result) : item
            ),
          }
        : undefined
  );

  const queryKey = queryKeys.coloring.books.detail(book.id);
  const cached = getCachedColoringBook(queryClient, book.id);
  if (!cached && (tagSyncError || tagsUnconfirmed)) return;
  if ((cached?.revision ?? 0) > (book.revision ?? 0)) return;
  // A read that started before the save would put the old revision back.
  void queryClient.cancelQueries({ queryKey, exact: true });
  queryClient.setQueryData(queryKey, cached ? mergeSavedBook(cached, result) : book);
};

export const cacheCreatedColoringBook = (
  queryClient: QueryClient,
  { book }: SaveBookWithTagsResult
): void => {
  runPostWriteEffect(logger, 'Coloring book cache write failed after creation', () => {
    // Safe even when the tags are unsure: each saved tag raises the server's revision, so it
    // refuses an edit made from this first revision.
    cacheSavedBook(queryClient, { book });
  });
  deferInvalidations(
    queryClient,
    [queryKeys.coloring.books.all],
    'Coloring book cache refresh failed after creation'
  );
};

export const cacheUpdatedColoringBook = (
  queryClient: QueryClient,
  result: SaveBookWithTagsResult
): void => {
  runPostWriteEffect(logger, 'Coloring book cache write failed after update', () => {
    cacheSavedBook(queryClient, result);
  });
  deferInvalidations(
    queryClient,
    [queryKeys.coloring.books.all],
    'Coloring book cache refresh failed after update'
  );
};

export const refreshFailedColoringBookUpdate = (queryClient: QueryClient): void => {
  void settleInvalidations(
    queryClient,
    [queryKeys.coloring.books.all, queryKeys.coloring.pages.all],
    'Coloring book cache refresh failed after update error'
  );
};

export const clearDeletedColoringBook = async (
  queryClient: QueryClient,
  bookId: string
): Promise<void> => {
  const deletedQueries: QueryFilters[] = [
    { queryKey: queryKeys.coloring.books.detail(bookId) },
    {
      queryKey: queryKeys.coloring.pages.all,
      predicate: query => {
        const [, scope, scopeId] = query.queryKey;
        if (scope === 'book' || scope === 'book-photos') return scopeId === bookId;
        if (scope === 'list' && typeof scopeId === 'string') {
          try {
            return (JSON.parse(scopeId) as ColoringPagesListOptions).bookId === bookId;
          } catch {
            return false;
          }
        }
        return (query.state.data as ColoringPageDTO | undefined)?.bookId === bookId;
      },
    },
  ];
  const results = await Promise.allSettled(
    deletedQueries.map(async filters => {
      await queryClient.cancelQueries(filters);
      if (filters.queryKey === queryKeys.coloring.pages.all) {
        for (const [key, data] of queryClient.getQueriesData<
          ListResult<ColoringPageDTO> | ColoringPageDTO
        >({
          ...filters,
          type: 'active',
        })) {
          if (key[1] === 'list' && data) {
            queryClient.setQueryData(key, { ...data, items: [], totalItems: 0, totalPages: 0 });
          } else if (key[1] === 'book') {
            queryClient.setQueryData(key, []);
          } else if (key[1] === 'book-photos') {
            queryClient.setQueryData(key, {});
          } else if (key[1] === 'detail') {
            queryClient.setQueryData(key, null);
          }
        }
      }
      await queryClient.invalidateQueries({ ...filters, refetchType: 'none' });
      queryClient.removeQueries({ ...filters, type: 'inactive' });
    })
  );
  results.forEach(result => {
    if (result.status === 'rejected') {
      logger.error('Deleted coloring book cache cleanup failed', result.reason);
    }
  });
  void settleInvalidations(
    queryClient,
    [
      queryKeys.coloring.books.lists(),
      queryKeys.coloring.tags.stats(),
      queryKeys.notesFeed.all,
      queryKeys.randomizerTargets.all,
    ],
    'Coloring book cache refresh failed after delete'
  );
};

export const refreshColoringBookAfterFormSave = (
  queryClient: QueryClient,
  operation: 'create' | 'update'
): Promise<void> =>
  settleInvalidations(
    queryClient,
    [
      queryKeys.coloring.books.all,
      queryKeys.coloring.pages.all,
      queryKeys.coloring.tags.stats(),
      queryKeys.randomizerTargets.all,
    ],
    operation === 'create'
      ? 'Post-create coloring book cache invalidation failed'
      : 'Post-update coloring book cache invalidation failed',
    'reason'
  );

export const refreshColoringBookTags = (queryClient: QueryClient): Promise<void> =>
  settleInvalidations(
    queryClient,
    [queryKeys.coloring.books.all, queryKeys.coloring.tags.stats()],
    'Coloring book tag cache refresh failed'
  );

export const getCachedColoringPage = (queryClient: QueryClient, pageId: string) =>
  queryClient.getQueryData<ColoringPageDTO>(queryKeys.coloring.pages.detail(pageId));

export const beginColoringPageMutation = async (
  queryClient: QueryClient,
  pageId: string,
  patch: UpdateColoringPageInput | undefined,
  effects: ColoringPageCommandEffects
): Promise<ColoringPageDTO | undefined> => {
  const key = queryKeys.coloring.pages.detail(pageId);
  await queryClient.cancelQueries({ queryKey: key });
  const previousPage = queryClient.getQueryData<ColoringPageDTO>(key);
  if (previousPage && patch && effects.shouldOptimisticallyUpdateDetail) {
    queryClient.setQueryData(key, applyColoringPageOptimisticPatch(previousPage, patch));
  }
  return previousPage;
};

export const cacheUpdatedColoringPage = (
  queryClient: QueryClient,
  page: ColoringPageDTO,
  effects: ColoringPageCommandEffects
): void => {
  runPostWriteEffect(logger, 'Coloring page cache write failed after update', () => {
    queryClient.setQueryData(queryKeys.coloring.pages.detail(page.id), page);
  });
  const invalidations = [];
  if (effects.shouldRefreshPageLists) {
    invalidations.push(queryKeys.coloring.pages.all);
  }
  if (effects.shouldRefreshBookProgress) {
    invalidations.push(queryKeys.coloring.books.detail(page.bookId));
    invalidations.push(queryKeys.coloring.books.lists());
  }
  void settleInvalidations(
    queryClient,
    invalidations,
    'Coloring page cache refresh failed after update'
  );
};

export const restoreColoringPage = (
  queryClient: QueryClient,
  pageId: string,
  previousPage: ColoringPageDTO | undefined
): void => {
  if (previousPage) {
    runPostWriteEffect(logger, 'Coloring page cache rollback failed', () => {
      queryClient.setQueryData(queryKeys.coloring.pages.detail(pageId), previousPage);
    });
  }
};

export const refreshSettledColoringPage = (
  queryClient: QueryClient,
  pageId: string,
  effects: ColoringPageCommandEffects
): void => {
  const invalidations = [];
  if (effects.shouldRefreshPageDetail) {
    invalidations.push(queryKeys.coloring.pages.detail(pageId));
  }
  if (effects.shouldRefreshPageLists) {
    invalidations.push(queryKeys.coloring.pages.all);
  }
  void settleInvalidations(
    queryClient,
    invalidations,
    'Coloring page cache refresh failed after settle'
  );
};
