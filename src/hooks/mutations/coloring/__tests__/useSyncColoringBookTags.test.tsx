import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { hashKey, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// pb-boundary-ignore: stubs the client so the test covers the real service code
import { pb } from '@/lib/pocketbase';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { useSyncColoringBookTags } from '../useSyncColoringBookTags';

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
  beforeEach(() => {
    // Run the real tag service against an authenticated PocketBase with no existing links.
    vi.spyOn(pb.authStore, 'isValid', 'get').mockReturnValue(true);
    vi.spyOn(pb.authStore, 'token', 'get').mockReturnValue('test-token');
    vi.spyOn(pb.authStore, 'record', 'get').mockReturnValue({
      id: 'user-1',
      collectionId: '_pb_users_auth_',
      collectionName: 'users',
    });
    vi.spyOn(pb, 'send')
      .mockRejectedValue(new Error('Unexpected request'))
      .mockResolvedValueOnce({ id: 'book-1', user: 'user-1' })
      .mockResolvedValueOnce({ page: 1, perPage: 1000, totalItems: 0, totalPages: 0, items: [] });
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
    const { result } = renderHook(() => useSyncColoringBookTags(), {
      wrapper: makeWrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({ bookId: 'book-1', tagIds: [] });
    });

    expect(pb.send).toHaveBeenCalledWith(
      '/api/collections/coloring_books/records/book-1',
      expect.anything()
    );
    for (const queryKey of [
      queryKeys.coloring.books.all,
      queryKeys.coloring.tags.book('book-1'),
      queryKeys.coloring.tags.stats(),
    ]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey });
    }
    expect(client.getQueryState(detailKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(overviewKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(coloringKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(diamondKey)?.isInvalidated).toBe(false);
  });

  it('preserves a successful sync when a cache refresh fails', async () => {
    const client = makeClient();
    const refreshError = new Error('Refresh failed');
    const originalInvalidate = client.invalidateQueries.bind(client);
    const invalidate = vi.spyOn(client, 'invalidateQueries').mockImplementation(filters => {
      if (
        filters?.queryKey &&
        hashKey(filters.queryKey) === hashKey(queryKeys.coloring.tags.book('book-1'))
      ) {
        return Promise.reject(refreshError);
      }
      return originalInvalidate(filters);
    });
    const response = { status: 'success', data: undefined, error: null };
    const { result } = renderHook(() => useSyncColoringBookTags(), {
      wrapper: makeWrapper(client),
    });

    let actual;
    await act(async () => {
      actual = await result.current.mutateAsync({ bookId: 'book-1', tagIds: [] });
    });

    expect(actual).toStrictEqual(response);
    expect(invalidate.mock.settledResults).toContainEqual({
      type: 'rejected',
      value: refreshError,
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.coloring.tags.book('book-1') });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.coloring.tags.stats() });
    await waitFor(() => expect(result.current.isPending).toBe(false));
  });
});
