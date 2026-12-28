import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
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

const shownBook = { id: 'book-1', revision: 5, tags: [tag] };

// Another device swapped Cozy for Animals before Flowers was added here.
const savedBook = {
  id: 'book-1',
  revision: 7,
  tags: [
    { ...tag, id: 'tag-2', name: 'Animals', slug: 'animals' },
    { ...tag, id: 'tag-3', name: 'Flowers', slug: 'flowers' },
  ],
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
function stubPocketBase(linkedTagIds: string[]) {
  const items = linkedTagIds.map(tagId => ({ id: `link-${tagId}`, book: 'book-1', tag: tagId }));
  return vi.spyOn(pb, 'send').mockImplementation(async (path, options) => {
    const [, collection, id] = /collections\/(\w+)\/records\/?(.*)$/.exec(path) ?? [];
    if (collection === 'coloring_books' || collection === 'coloring_tags') {
      return { id, user: 'user-1' };
    }
    if (path === LINKS_PATH && options.method === 'GET') {
      return { page: 1, perPage: 1000, totalItems: items.length, totalPages: 1, items };
    }
    if (path === LINKS_PATH && options.method === 'POST') return { id: 'new-link' };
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
      await result.current.mutateAsync({ bookId: 'book-1', tagIds: [], shownTagIds: ['tag-1'] });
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

  // Removing the book would close its page and lose a note being typed.
  it.each([
    { refresh: 'works', readBook: async () => savedBook, cached: savedBook },
    {
      refresh: 'fails',
      readBook: async () => {
        throw new Error('offline');
      },
      cached: shownBook,
    },
  ])('keeps the book on the page when the tag refresh $refresh', async ({ readBook, cached }) => {
    const client = makeClient();
    const detailKey = queryKeys.coloring.books.detail('book-1');
    client.setQueryData(detailKey, shownBook);
    stubPocketBase(['tag-1']);
    const { result } = renderHook(
      () => {
        useQuery({ queryKey: detailKey, queryFn: readBook, staleTime: Infinity });
        return useSyncColoringBookTags();
      },
      { wrapper: makeWrapper(client) }
    );

    await act(async () => {
      await result.current.mutateAsync({
        bookId: 'book-1',
        tagIds: ['tag-1', 'tag-3'],
        shownTagIds: ['tag-1'],
      });
    });

    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(client.getQueryData(detailKey)).toEqual(cached);
  });
});
