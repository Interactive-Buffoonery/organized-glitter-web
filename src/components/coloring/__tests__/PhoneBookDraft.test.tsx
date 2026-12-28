import '@testing-library/jest-dom/vitest';
import { expect, it } from 'vitest';
import { AuthContext, type AuthContextType } from '@/contexts/AuthContext';
import { queryKeys } from '@/hooks/queries/queryKeys';
import {
  captureSessionDrafts,
  clearSessionDrafts,
  completeSessionRecovery,
} from '@/services/auth/sessionRecovery';
import { createTestQueryClient, renderWithProviders, screen, userEvent } from '@/test-utils';
import ColoringBookEditDrawer from '../ColoringBookEditDrawer';

it('restores a session draft when reopening a cached book on a phone', async ({
  onTestFinished,
}) => {
  const width = window.innerWidth;
  onTestFinished(() => {
    window.innerWidth = width;
    clearSessionDrafts();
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
    coverImage: '',
    updatedAt: '2026-01-01T00:00:00Z',
  });
  queryClient.setQueryData(publishers.list('reader'), { items: [] });
  queryClient.setQueryData(illustrators.list('reader'), { items: [] });
  const editor = (
    <AuthContext.Provider value={auth}>
      <ColoringBookEditDrawer bookId="book" isOpen onOpenChange={() => {}} />
    </AuthContext.Provider>
  );
  const { rerender } = renderWithProviders(editor, { queryClient });
  const title = () => screen.getByRole('textbox', { name: /Title/ });
  await user.type(title(), ' in bloom');
  captureSessionDrafts('reader', 'expired');
  rerender(<></>);
  completeSessionRecovery('reader');
  rerender(editor);
  expect(title()).toHaveValue('Garden in bloom');
});
