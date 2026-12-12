import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { NotesFeedService } from '@/services/pocketbase/notesFeed.service';
import { useNotesFeed } from '../useNotesFeed';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'reader' } }) }));

it('waits for a request before loading a large archive and keeps that choice scoped', async () => {
  const client = new QueryClient();
  const list = vi.spyOn(NotesFeedService, 'listForUser').mockResolvedValue({
    page: 1,
    perPage: 30,
    totalItems: 301,
    totalPages: 11,
    totalsAreSnapshot: false,
    items: [],
  });
  const archive = vi.spyOn(NotesFeedService, 'archive').mockResolvedValue([]);
  const { result, rerender, unmount } = renderHook(
    (photos: boolean) => useNotesFeed({ craft: 'diamond', hasImage: photos }),
    {
      initialProps: false,
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }
  );
  try {
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    expect(archive).not.toHaveBeenCalled();
    act(() => result.current.loadArchive?.());
    await waitFor(() => expect(result.current.archive?.isSuccess).toBe(true));
    rerender(true);
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    expect(archive).toHaveBeenCalledTimes(1);
  } finally {
    unmount();
    client.clear();
    list.mockRestore();
    archive.mockRestore();
  }
});
