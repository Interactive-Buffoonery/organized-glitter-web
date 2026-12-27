import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { hashKey, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { queryKeys } from '@/hooks/queries/queryKeys';
import { useSyncColoringBookTags } from '../useSyncColoringBookTags';

const { syncBookTagsMock } = vi.hoisted(() => ({ syncBookTagsMock: vi.fn() }));

vi.mock('@/services/pocketbase/coloringTags.service', () => ({
  ColoringTagService: { syncBookTags: syncBookTagsMock },
}));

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

describe('useSyncColoringBookTags', () => {
  beforeEach(() => vi.clearAllMocks());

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
    syncBookTagsMock.mockResolvedValue({ status: 'success', data: undefined, error: null });
    const { result } = renderHook(() => useSyncColoringBookTags(), {
      wrapper: makeWrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({ bookId: 'book-1', tags: [], shownTags: [tag] });
    });

    expect(syncBookTagsMock).toHaveBeenCalledWith('book-1', [], ['tag-1']);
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
    const originalInvalidate = client.invalidateQueries.bind(client);
    const invalidate = vi.spyOn(client, 'invalidateQueries').mockImplementation(filters => {
      if (hashKey(filters?.queryKey ?? []) === hashKey(queryKeys.coloring.books.all)) {
        return Promise.reject(new Error('Refresh failed'));
      }
      return originalInvalidate(filters);
    });
    const response = { status: 'success', data: undefined, error: null };
    syncBookTagsMock.mockResolvedValue(response);
    const { result } = renderHook(() => useSyncColoringBookTags(), {
      wrapper: makeWrapper(client),
    });

    let actual;
    await act(async () => {
      actual = await result.current.mutateAsync({ bookId: 'book-1', tags: [tag], shownTags: [] });
    });

    expect(actual).toBe(response);
    expect(syncBookTagsMock).toHaveBeenCalledWith('book-1', ['tag-1'], []);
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
    syncBookTagsMock.mockImplementation(async () => {
      // Another device removed Flowers again, then a note saved here cached that book.
      client.setQueryData(detailKey, { id: 'book-1', revision: 8, tags: [animals] });
      return { status: 'success', data: undefined, error: null };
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
