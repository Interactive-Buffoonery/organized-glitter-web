import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  books: { create: vi.fn(), update: vi.fn(), getOne: vi.fn() },
  tags: { getOne: vi.fn() },
  bookTags: { getFullList: vi.fn() },
}));

// The network boundary: these replies follow PocketBase, which only includes
// related tags when the request asks for them.
vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: { token: 'token', isValid: true, record: { id: 'user-1' }, onChange: vi.fn() },
    filter: (value: string) => value,
    collection: (name: string) =>
      ({ coloring_books: api.books, coloring_tags: api.tags })[name] ?? api.bookTags,
  },
  resolveFileUrl: vi.fn(),
}));

import { queryKeys } from '@/hooks/queries/queryKeys';
import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';
import { useCreateColoringBook } from '../useCreateColoringBook';
import { useUpdateColoringBook } from '../useUpdateColoringBook';

const detailKey = queryKeys.coloring.books.detail('book-1');

const bookReply = (options?: { expand?: string }) => ({
  id: 'book-1',
  user: 'user-1',
  title: 'Book',
  status: 'purchased',
  total_pages: 20,
  revision: 4,
  created: '2026-01-01',
  updated: '2026-01-02',
  ...(options?.expand?.includes('coloring_book_tags_via_book.tag')
    ? {
        expand: {
          coloring_book_tags_via_book: ['animals', 'cozy'].map(name => ({
            id: `link-${name}`,
            expand: { tag: { id: name, user: 'user-1', name, slug: name, color: '#14b8a6' } },
          })),
        },
      }
    : {}),
});

const setup = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return {
    client,
    hooks: renderHook(
      () => ({ create: useCreateColoringBook(), update: useUpdateColoringBook() }),
      {
        wrapper,
      }
    ).result,
  };
};

describe('tags kept in the cache after a coloring book save', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.books.create.mockResolvedValue(bookReply());
    api.books.update.mockImplementation(async (_id, _patch, options) => bookReply(options));
    api.tags.getOne.mockResolvedValue({ id: 'cozy', user: 'user-1' });
    api.books.getOne.mockImplementation(async (_id, options) => {
      if (options.expand) throw new Error('offline');
      return { id: 'book-1', user: 'user-1' };
    });
  });

  it.each([
    { save: 'notes', variables: { patch: { notes: 'New note' } }, headers: undefined },
    {
      save: 'the edit form',
      variables: { patch: { title: 'Book' }, expectedRevision: 3 },
      headers: { 'X-OG-Expected-Revision': '3' },
    },
  ])('keeps tags when $save did not change them', async ({ variables, headers }) => {
    const { client, hooks } = setup();

    await act(() => hooks.current.update.mutateAsync({ bookId: 'book-1', ...variables }));

    const cached = client.getQueryData<ColoringBookDTO>(detailKey);
    expect(cached?.tags?.map(tag => tag.name)).toStrictEqual(['animals', 'cozy']);
    expect(api.books.update.mock.calls[0][2].headers).toStrictEqual(headers);
  });

  it.each([
    { reason: 'an edit cannot reload them', expectedRevision: 3 },
    { reason: 'their own save fails', expectedRevision: undefined },
  ])(
    'shows the saved fields with the last loaded tags when $reason',
    async ({ expectedRevision }) => {
      api.bookTags.getFullList.mockRejectedValue(new Error('offline'));
      const { client, hooks } = setup();
      client.setQueryData(detailKey, { id: 'book-1', title: 'Old', revision: 3, tags: [] });

      await act(() =>
        hooks.current.update.mutateAsync({
          bookId: 'book-1',
          patch: { title: 'Book' },
          tagIds: ['space'],
          expectedRevision,
        })
      );

      expect(client.getQueryData(detailKey)).toMatchObject({
        title: 'Book',
        revision: 3,
        tags: [],
      });
    }
  );

  it('keeps a new book at its first revision when its tags cannot be reloaded', async () => {
    api.books.create.mockResolvedValue({ ...bookReply(), revision: 0 });
    api.bookTags.getFullList.mockResolvedValue([{ id: 'link-cozy', tag: 'cozy' }]);
    const { client, hooks } = setup();

    await act(() =>
      hooks.current.create.mutateAsync({ input: { title: 'Book' }, tagIds: ['cozy'] })
    );

    expect(client.getQueryData(detailKey)).toMatchObject({ title: 'Book', revision: 0 });
  });
});
