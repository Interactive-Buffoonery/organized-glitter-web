import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { hashKey, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// pb-boundary-ignore: stubs the client so the test covers the real service code
import { pb } from '@/lib/pocketbase';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { useSyncColoringBookTags } from '../useSyncColoringBookTags';

const LINKS_PATH = '/api/collections/coloring_book_tags/records';

const tag = {
  id: 'tag-1',
  userId: 'user-1',
  name: 'Cozy',
  slug: 'cozy',
  color: '#14b8a6',
  createdAt: '',
  updatedAt: '',
};

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

function makeWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(QueryClientProvider, { client }, children);
  };
}

// Runs the real tag service against an authenticated PocketBase holding these tag links.
function stubPocketBase(linkedTagIds: string[], onAddLink?: () => void) {
  const items = linkedTagIds.map(tagId => ({ id: `link-${tagId}`, book: 'book-1', tag: tagId }));
  return vi.spyOn(pb, 'send').mockImplementation(async (path, options) => {
    const [, collection, id] = /collections\/(\w+)\/records\/?(.*)$/.exec(path) ?? [];
    if (collection === 'coloring_books' || collection === 'coloring_tags') {
      return { id, user: 'user-1' };
    }
    if (path === LINKS_PATH && options.method === 'GET') {
      return { page: 1, perPage: 1000, totalItems: items.length, totalPages: 1, items };
    }
    if (path === LINKS_PATH && options.method === 'POST') {
      onAddLink?.();
      return { id: 'new-link' };
    }
    if (collection === 'coloring_book_tags' && options.method === 'DELETE') return true;
    throw new Error(`Unexpected request: ${options.method} ${path}`);
  });
}

describe('useSyncColoringBookTags', () => {
  beforeEach(() => {
    vi.spyOn(pb.authStore, 'isValid', 'get').mockReturnValue(true);
    vi.spyOn(pb.authStore, 'token', 'get').mockReturnValue('test-token');
    vi.spyOn(pb.authStore, 'record', 'get').mockReturnValue({
      id: 'user-1',
      collectionId: '_pb_users_auth_',
      collectionName: 'users',
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('refreshes book, tag, and coloring Stats queries after a successful sync', async () => {
    const client = makeClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const detailKey = queryKeys.coloring.books.detail('book-1');
    client.setQueryData(detailKey, { id: 'book-1' });
    const overviewKey = queryKeys.stats.overview('user-1');
    const coloringKey = queryKeys.stats.coloringCollection('user-1');
    const diamondKey = queryKeys.stats.summary('user-1', 2026);
    for (const key of [overviewKey, coloringKey, diamondKey]) {
      client.setQueryData(key, { total: 1 });
    }
    const send = stubPocketBase(['tag-1']);
    const { result } = renderHook(() => useSyncColoringBookTags(), {
      wrapper: makeWrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({ bookId: 'book-1', tags: [], shownTags: [tag] });
    });

    expect(send).toHaveBeenCalledWith(
      `${LINKS_PATH}/link-tag-1`,
      expect.objectContaining({ method: 'DELETE' })
    );
    for (const queryKey of [queryKeys.coloring.books.all, queryKeys.coloring.tags.stats()]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey });
    }
    expect(client.getQueryState(detailKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(overviewKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(coloringKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(diamondKey)?.isInvalidated).toBe(false);
  });

  it('keeps the saved tags when the book refresh fails', async () => {
    const client = makeClient();
    const detailKey = queryKeys.coloring.books.detail('book-1');
    client.setQueryData(detailKey, { id: 'book-1', tags: [] });
    const refreshError = new Error('Refresh failed');
    const originalInvalidate = client.invalidateQueries.bind(client);
    const invalidate = vi.spyOn(client, 'invalidateQueries').mockImplementation(filters => {
      if (hashKey(filters?.queryKey ?? []) === hashKey(queryKeys.coloring.books.all)) {
        return Promise.reject(refreshError);
      }
      return originalInvalidate(filters);
    });
    const send = stubPocketBase([]);
    const { result } = renderHook(() => useSyncColoringBookTags(), {
      wrapper: makeWrapper(client),
    });

    let actual;
    await act(async () => {
      actual = await result.current.mutateAsync({ bookId: 'book-1', tags: [tag], shownTags: [] });
    });

    expect(actual).toStrictEqual({ status: 'success', data: undefined, error: null });
    expect(send).toHaveBeenCalledWith(
      LINKS_PATH,
      expect.objectContaining({ method: 'POST', body: { book: 'book-1', tag: 'tag-1' } })
    );
    expect(invalidate.mock.settledResults).toContainEqual({
      type: 'rejected',
      value: refreshError,
    });
    expect(client.getQueryData(detailKey)).toEqual({ id: 'book-1', tags: [tag] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.coloring.books.all });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.coloring.tags.stats() });
    await waitFor(() => expect(result.current.isPending).toBe(false));
  });

  it('leaves a newer cached book alone when the tag change finishes', async () => {
    const client = makeClient();
    const detailKey = queryKeys.coloring.books.detail('book-1');
    const animals = { ...tag, id: 'tag-2', name: 'Animals', slug: 'animals' };
    const flowers = { ...tag, id: 'tag-3', name: 'Flowers', slug: 'flowers' };
    client.setQueryData(detailKey, { id: 'book-1', revision: 5, tags: [tag] });
    stubPocketBase(['tag-1'], () => {
      // Another device removed Flowers again, then a note saved here cached that book.
      client.setQueryData(detailKey, { id: 'book-1', revision: 8, tags: [animals] });
    });
    const { result } = renderHook(() => useSyncColoringBookTags(), {
      wrapper: makeWrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({
        bookId: 'book-1',
        tags: [tag, flowers],
        shownTags: [tag],
      });
    });

    expect(client.getQueryData(detailKey)).toEqual({
      id: 'book-1',
      revision: 8,
      tags: [animals],
    });
  });
});
