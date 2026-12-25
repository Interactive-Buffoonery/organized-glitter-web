import type { ComponentProps } from 'react';
import { expect, it, renderWithProviders, screen } from '@/test-utils';
import { AuthContext } from '@/contexts/AuthContext';
import { ManageListsLayout } from './ManageListsLayout';

const auth = {
  user: { id: 'owner' },
  initialCheckComplete: true,
  isLoading: false,
} as ComponentProps<typeof AuthContext.Provider>['value'];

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
