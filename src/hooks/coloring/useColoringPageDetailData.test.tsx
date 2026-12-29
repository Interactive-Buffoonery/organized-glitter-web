import type { ComponentProps } from 'react';
import { createTestQueryClient, expect, it, renderWithProviders, screen } from '@/test-utils';
import { AuthContext } from '@/contexts/AuthContext';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { useColoringPageDetailData } from './useColoringPageDetailData';

it('preloads the next page past 500 without replacing a denied detail', async () => {
  const queryClient = createTestQueryClient();
  const keys = queryKeys.coloring;
  const pages = Array.from({ length: 501 }, (_, index) => ({
    id: String(index + 1),
    bookId: 'book',
    photos: [],
  }));
  queryClient.setQueryData(keys.books.detail('book'), { id: 'book' });
  queryClient.setQueryData(keys.pages.detail('500'), pages[499]);
  const deniedKey = keys.pages.detail('499');
  await queryClient
    .fetchQuery({ queryKey: deniedKey, queryFn: () => Promise.reject(new Error('Denied')) })
    .catch(() => undefined);
  queryClient.setQueryData(keys.pages.book('book'), pages);
  queryClient.setQueryData(keys.pages.list({ bookId: 'book', sort: 'page_number', perPage: 500 }), {
    items: pages.slice(0, 500),
  });
  function NextPage() {
    const { nextPage } = useColoringPageDetailData({ bookId: 'book', pageId: '500' });
    return <span>{nextPage?.id}</span>;
  }
  const auth = { user: null } as ComponentProps<typeof AuthContext.Provider>['value'];
  renderWithProviders(
    <AuthContext.Provider value={auth}>
      <NextPage />
    </AuthContext.Provider>,
    { queryClient }
  );
  expect(screen.getByText('501')).toBeVisible();
  expect(queryClient.getQueryData(keys.pages.detail('501'))).toStrictEqual(pages[500]);
  expect(queryClient.getQueryState(deniedKey)?.status).toBe('error');
});
