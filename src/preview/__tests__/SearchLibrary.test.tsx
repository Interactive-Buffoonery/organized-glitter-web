import type { ComponentProps } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { Route, Routes, useNavigate } from 'react-router-dom';
import { expect, it, vi } from 'vitest';

import { AuthContext } from '@/contexts/AuthContext';
import { act, renderWithProviders, screen, userEvent } from '@/test-utils';
import SearchLibrary from '../SearchLibrary';

// Network boundary: a library with more matches than one batch of rows.
vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: {
      isValid: true,
      token: 'token',
      record: { id: 'user-1' },
      onChange: () => () => {},
    },
    filter: (expression: string) => expression,
    collection: (name: string) => ({
      getFirstListItem: async () => ({
        vertical_enabled: { diamond_painting: true, coloring_books: false },
      }),
      getFullList: async () =>
        name === 'projects'
          ? Array.from({ length: 450 }, (_, index) => ({
              id: `kit-${index + 1}`,
              title: `Dragon ${index + 1}`,
              image: '',
              status: 'purchased',
              updated: '2026-12-01 12:00:00.000Z',
            }))
          : [],
      getList: async () => ({ page: 1, perPage: 1, totalItems: 0, totalPages: 0, items: [] }),
    }),
  },
  resolveFileUrl: () => '',
  getFileUrl: () => '',
}));

function Kit() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      Back
    </button>
  );
}

it('reaches every match by scrolling and keeps them drawn after going Back', async () => {
  // jsdom has no layout, so the test reports when the end of the list is near.
  let reachEnd = () => {};
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        reachEnd = () => callback([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    }
  );
  const user = userEvent.setup();
  renderWithProviders(
    <AuthContext.Provider
      value={{ user: { id: 'user-1' } } as ComponentProps<typeof AuthContext.Provider>['value']}
    >
      <Routes>
        <Route path="/search" element={<SearchLibrary />} />
        <Route path="*" element={<Kit />} />
      </Routes>
    </AuthContext.Provider>,
    // The shared test client drops unused entries at once; Back reads one.
    { initialRoute: '/search', queryClient: new QueryClient() }
  );
  const drawn = () => screen.getAllByText(/^Dragon \d+$/).length;

  await user.type(await screen.findByLabelText('Search library'), 'dragon');
  await screen.findByText('Dragon 1');
  expect(drawn()).toBe(200);

  act(() => reachEnd());
  expect(drawn()).toBe(400);
  act(() => reachEnd());
  expect(drawn()).toBe(450);

  await user.click(screen.getByText('Dragon 430'));
  await user.click(await screen.findByRole('button', { name: 'Back' }));
  await screen.findByText('Dragon 1');
  expect(drawn()).toBe(450);
});
