import type { ComponentProps } from 'react';
import posthog from 'posthog-js';
import { afterEach, expect, it, renderWithProviders, screen, userEvent, vi } from '@/test-utils';
import { AuthContext } from '@/contexts/AuthContext';
// pb-boundary-ignore: stubs the client so the test covers the real service code
import { pb } from '@/lib/pocketbase';
import { signInForTest, clearTestSession } from '@/services/auth/__tests__/testSession';
import { BookTaxonomyListTab } from './BookTaxonomyListTab';

afterEach(() => {
  vi.restoreAllMocks();
  clearTestSession();
});

it.each(['publisher', 'illustrator'] as const)(
  'attributes a new %s to Manage lists',
  async singular => {
    signInForTest('owner');
    const auth = { user: { id: 'owner' } } as ComponentProps<typeof AuthContext.Provider>['value'];
    // Keep analytics local and return the new PocketBase record after creation.
    const capture = vi.spyOn(posthog, 'capture').mockReturnValue(undefined);
    const items: { id: string; name: string; user: string }[] = [];
    vi.spyOn(pb, 'send').mockImplementation(async (_, options) => {
      if (options?.method === 'POST') {
        const record = { id: 'new', name: 'Fox', user: 'owner' };
        items.push(record);
        return record;
      }
      return {
        items: [...items],
        totalItems: items.length,
        totalPages: items.length,
        page: 1,
        perPage: 500,
      };
    });
    const user = userEvent.setup();
    renderWithProviders(
      <AuthContext.Provider value={auth}>
        <BookTaxonomyListTab kind={`${singular}s`} />
      </AuthContext.Provider>
    );
    await user.click(screen.getByRole('button', { name: 'Add ' + singular }));
    await user.type(screen.getByLabelText('Name'), 'Fox');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Fox')).toBeVisible();
    expect(capture).toHaveBeenCalledWith(
      'book_' + singular + '_created',
      expect.objectContaining({ surface: 'manage_lists' })
    );
  }
);
