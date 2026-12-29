import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act } from '@testing-library/react';
import { vi } from 'vitest';
import { queryKeys } from '@/hooks/queries/queryKeys';
import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';
import {
  createTestQueryClient,
  expect,
  it,
  renderWithProviders,
  screen,
  waitFor,
} from '@/test-utils';

const tag = { id: 'tag-1', user: 'user-1', name: 'Cozy', slug: 'cozy', color: '#14b8a6' };

vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: { token: 'token', isValid: true, record: { id: 'user-1' }, onChange: vi.fn() },
    filter: (expression: string) => expression,
    collection: (name: string) => ({
      getOne: async (id: string) => ({
        id,
        user: 'user-1',
        title: 'Worlds of Wonder',
        status: 'purchased',
        expand: { coloring_book_tags_via_book: [{ id: 'link-1', expand: { tag } }] },
      }),
      getList: async () => {
        const items =
          name === 'coloring_book_tags' ? [{ id: 'link-1', tag: 'tag-1', expand: { tag } }] : [];
        return { page: 1, perPage: 200, totalItems: items.length, totalPages: 1, items };
      },
      getFullList: async () => [],
    }),
  },
  getFileUrl: () => '',
}));

vi.mock('@/services/auth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/services/auth')>()),
  isAuthenticated: () => true,
  getCurrentUserId: () => 'user-1',
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('react-router-dom', async importOriginal => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useParams: () => ({ id: 'book-1' }),
}));
vi.mock('@/components/layout/MainLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

import ColoringBookDetail from '../ColoringBookDetail';

it('shows no tags once the last one is removed from the saved book', async () => {
  const queryClient = createTestQueryClient();
  renderWithProviders(<ColoringBookDetail />, { queryClient });
  expect(await screen.findByText('Cozy')).toBeInTheDocument();
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));

  act(() => {
    queryClient.setQueryData<ColoringBookDTO>(
      queryKeys.coloring.books.detail('book-1'),
      book => book && { ...book, tags: [] }
    );
  });

  await waitFor(() => expect(screen.queryByText('Cozy')).not.toBeInTheDocument());
});
