import '@testing-library/jest-dom/vitest';
import { expect, it } from 'vitest';
import { AuthContext, type AuthContextType } from '@/contexts/AuthContext';
import { queryKeys } from '@/hooks/queries/queryKeys';
import {
  createTestQueryClient,
  fireEvent,
  renderWithProviders,
  screen,
  userEvent,
} from '@/test-utils';
import ColoringBookEditDrawer from '../ColoringBookEditDrawer';

it('keeps title and cover edits usable when a phone rotates and rotates back', async ({
  onTestFinished,
}) => {
  const width = window.innerWidth;
  onTestFinished(() => {
    window.innerWidth = width;
    localStorage.clear();
  });
  window.innerWidth = 390;
  const user = userEvent.setup();
  const queryClient = createTestQueryClient();
  const auth = {
    user: { id: 'reader' },
    initialCheckComplete: true,
    isLoading: false,
  } as AuthContextType;
  const { books, publishers, illustrators } = queryKeys.coloring;
  queryClient.setQueryData(books.detail('book'), {
    id: 'book',
    userId: 'reader',
    title: 'Garden',
    status: 'purchased',
    totalPages: 12,
    coverImage: 'garden.jpg',
    updatedAt: '2026-01-01T00:00:00Z',
  });
  queryClient.setQueryData(publishers.list('reader'), { items: [] });
  queryClient.setQueryData(illustrators.list('reader'), { items: [] });
  renderWithProviders(
    <AuthContext.Provider value={auth}>
      <ColoringBookEditDrawer bookId="book" isOpen onOpenChange={() => {}} />
    </AuthContext.Provider>,
    { queryClient }
  );

  const title = () => screen.getByRole('textbox', { name: /Title/ });
  await user.type(title(), ' in bloom');
  await user.click(screen.getByRole('button', { name: 'Remove cover image' }));

  for (const nextWidth of [844, 390]) {
    window.innerWidth = nextWidth;
    fireEvent.resize(window);
    expect(title()).toHaveValue('Garden in bloom');
    expect(screen.getByText('choose a file')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  }
});
