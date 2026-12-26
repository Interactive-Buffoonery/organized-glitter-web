import type { ComponentProps } from 'react';
import { afterEach, expect, it, renderWithProviders, screen, userEvent, vi } from '@/test-utils';
import { AuthContext } from '@/contexts/AuthContext';
// pb-boundary-ignore: stubs the client so the test covers the real service code
import { pb } from '@/lib/pocketbase';
import { BookTaxonomyListTab } from '@/components/profile/BookTaxonomyListTab';
import { ManageListsLayout } from './ManageListsLayout';
import ColoringMediumList from '@/pages/ColoringMediumList';

const auth = {
  user: { id: 'owner' },
  initialCheckComplete: true,
  isLoading: false,
} as ComponentProps<typeof AuthContext.Provider>['value'];
afterEach(() => {
  vi.restoreAllMocks();
});

it('recognizes the Manage lists index with a trailing slash', () => {
  renderWithProviders(
    <AuthContext.Provider value={{ ...auth!, user: null }}>
      <ManageListsLayout />
    </AuthContext.Provider>,
    { initialRoute: '/options/' }
  );
  expect(screen.queryByRole('link', { name: 'All lists' })).toBeNull();
  expect(screen.getByRole('navigation', { name: 'Lists' })).toBeVisible();
});

it.each([
  ['publishers', <BookTaxonomyListTab kind="publishers" />],
  ['illustrators', <BookTaxonomyListTab kind="illustrators" />],
  ['coloring mediums', <ColoringMediumList />],
] as const)('retries a failed list of %s before showing an empty state', async (label, list) => {
  // Fail the PocketBase request once, then serve a genuinely empty list.
  let failed = false;
  vi.spyOn(pb, 'send').mockImplementation(async path => {
    if (
      !failed &&
      path.includes(label === 'coloring mediums' ? 'coloring_mediums' : 'book_' + label)
    ) {
      failed = true;
      throw new Error('Unavailable');
    }
    return { page: 1, perPage: 500, items: [], totalItems: 0, totalPages: 0 };
  });
  const user = userEvent.setup();
  renderWithProviders(<AuthContext.Provider value={auth}>{list}</AuthContext.Provider>);
  await user.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(new RegExp('added any .*' + label + ' yet'))).toBeVisible();
});
