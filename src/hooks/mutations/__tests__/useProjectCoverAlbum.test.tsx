import { act, createTestQueryClient, renderHookWithProviders } from '@/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { useProjectCoverAlbum } from '../useProjectCoverAlbum';

// The PocketBase boundary returns the records read and written by the real service.
vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: {
      isValid: true,
      token: 'token',
      record: { id: 'user-123' },
      onChange: () => () => {},
    },
    collection: () => ({
      getOne: async () => ({ id: 'project-123', user: 'user-123', image: '', album: [] }),
      update: async () => ({ id: 'project-123', user: 'user-123', image: 'new.jpg' }),
    }),
  },
}));

describe('useProjectCoverAlbum', () => {
  it('marks cached overview, monthly finish and notes thumbnails stale after replacing a cover', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setDefaultOptions({ queries: { gcTime: Infinity, staleTime: Infinity } });
    const keys = [
      queryKeys.stats.overview('user-123'),
      queryKeys.stats.completedKitsInMonth('user-123', 2026, 10),
      queryKeys.notesFeed.list('user-123', {}),
    ];
    keys.forEach(key => queryClient.setQueryData(key, { cover: 'old.jpg' }));
    const { result } = renderHookWithProviders(() => useProjectCoverAlbum('project-123'), {
      queryClient,
    });

    await act(async () => {
      const saved = await result.current.mutateAsync({
        type: 'replace-cover',
        file: new File(['new'], 'new.jpg', { type: 'image/jpeg' }),
      });
      expect(saved.image).toBe('new.jpg');
    });

    keys.forEach(key => expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true));
  });
});
