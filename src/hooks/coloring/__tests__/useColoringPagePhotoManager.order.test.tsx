import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { AuthProvider } from '@/contexts/AuthContext';
// pb-boundary-ignore: stubs the client so the test covers the real service code
import { pb } from '@/lib/pocketbase';
import { act, createTestQueryClient, expect, it, vi } from '@/test-utils';
import { useColoringPageCommandExecutor } from '../useColoringPageCommandExecutor';
import { useColoringPagePhotoManager } from '../useColoringPagePhotoManager';

it('skips a repeated main photo change before the page prop refreshes', async () => {
  const client = createTestQueryClient();
  // Return the server's reordered photos while the parent still has the old page.
  const send = vi.spyOn(pb, 'send').mockResolvedValue({
    id: 'page-1',
    book: 'book-1',
    page_number: 1,
    status: 'not_started',
    photos: ['extra.jpg', 'main.jpg'],
  });
  const page = {
    id: 'page-1',
    bookId: 'book-1',
    pageNumber: 1,
    status: 'not_started' as const,
    photos: ['main.jpg', 'extra.jpg'],
    mediumIds: [],
    revealedSubject: '',
    revealedAt: '',
    startedAt: '',
    completedAt: '',
    createdAt: '',
    updatedAt: '',
  };
  try {
    const { result } = renderHook(
      () => useColoringPagePhotoManager(page, useColoringPageCommandExecutor()),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>
            <AuthProvider>{children}</AuthProvider>
          </QueryClientProvider>
        ),
      }
    );
    await act(async () => {
      const updated = await result.current.setMainPhoto('extra.jpg');
      expect(updated?.photos).toStrictEqual(['extra.jpg', 'main.jpg']);
      expect(await result.current.setMainPhoto('extra.jpg')).toBeNull();
    });
    expect(send).toHaveBeenCalledTimes(1);
  } finally {
    send.mockRestore();
  }
});
