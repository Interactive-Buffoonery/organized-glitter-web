import type { ComponentProps } from 'react';
import { AuthContext } from '@/contexts/AuthContext';
import EditTagDialog from '../EditTagDialog';
import { afterEach, expect, it, renderWithProviders, screen, userEvent, vi } from '@/test-utils';
import { pb } from '@/lib/pocketbase';
import { signInForTest, clearTestSession } from '@/services/auth/__tests__/testSession';

afterEach(() => {
  vi.restoreAllMocks();
  clearTestSession();
});

it('preserves a concurrent diamond tag rename when saving only the color', async () => {
  signInForTest('owner');
  const auth = { user: { id: 'owner' } } as ComponentProps<typeof AuthContext.Provider>['value'];
  const tag = {
    name: 'Fox',
    id: 'tag',
    slug: 'fox',
    color: '#123456',
    userId: 'owner',
    createdAt: '',
    updatedAt: '',
  };
  // PocketBase already holds the other editor’s rename when this dialog writes.
  let saved = { ...tag, user: 'owner', name: 'Owl', slug: 'owl' };
  vi.spyOn(pb, 'send').mockImplementation(async (_, options) => {
    if (options?.method === 'PATCH') saved = { ...saved, ...(options.body as object) };
    return saved;
  });
  const user = userEvent.setup();
  renderWithProviders(
    <AuthContext.Provider value={auth}>
      <EditTagDialog tag={tag} />
    </AuthContext.Provider>
  );
  for (const name of ['Edit Fox', 'Select color #EF4444', 'Update tag'])
    await user.click(screen.getByRole('button', { name }));
  await vi.waitFor(() => expect(saved.color).toBe('#EF4444'));
  expect(saved.name).toBe('Owl');
});
