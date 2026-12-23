import {
  act,
  beforeEach,
  describe,
  expect,
  it,
  renderHookWithProviders,
  waitFor,
} from '@/test-utils';
import { createTestQueryClient } from '@/test-utils';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { vi } from 'vitest';

const { mockUpdate, mockUseAuth } = vi.hoisted(() => ({
  mockUpdate: vi.fn(),
  mockUseAuth: vi.fn(),
}));

vi.doMock('@/services/pocketbase/projects.service', () => ({
  projectsService: {
    update: mockUpdate,
  },
}));

vi.doMock('@/hooks/useAuth', () => ({
  useAuth: mockUseAuth,
}));

const { useUpdateProjectStatus } = await import('../useUpdateProjectStatus');

describe('useUpdateProjectStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: 'user-123' },
    });
  });

  it('rolls back without retrying when the status response is lost', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(['projects', 'detail', 'project-123'], {
      id: 'project-123',
      status: 'wishlist',
    });

    const ambiguousFailure = {
      type: 'network',
      message: 'response lost after server commit',
      retryable: true,
    };
    mockUpdate.mockRejectedValue(ambiguousFailure);

    const { result } = renderHookWithProviders(() => useUpdateProjectStatus(), { queryClient });

    await act(async () => {
      await expect(
        result.current.mutateAsync({
          projectId: 'project-123',
          nextStatus: 'archived',
        })
      ).rejects.toMatchObject(ambiguousFailure);
    });

    await waitFor(() => {
      expect(queryClient.getQueryData(['projects', 'detail', 'project-123'])).toEqual({
        id: 'project-123',
        status: 'wishlist',
      });
    });

    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it('refreshes Notes after a status change and keeps the pages already loaded', async () => {
    const queryClient = createTestQueryClient();
    const feedKey = queryKeys.notesFeed.list('user-123', {});
    const targetsKey = [...queryKeys.noteTargets.lists(), 'user-123'];
    const loaded = { pages: [{ page: 1 }, { page: 2 }], pageParams: [{ page: 1 }, { page: 2 }] };
    queryClient.setQueryData(feedKey, loaded);
    queryClient.setQueryData(targetsKey, []);
    mockUpdate.mockResolvedValue({ id: 'project-123', status: 'archived' });

    const { result } = renderHookWithProviders(() => useUpdateProjectStatus(), { queryClient });
    await act(() =>
      result.current.mutateAsync({ projectId: 'project-123', nextStatus: 'archived' })
    );

    expect(queryClient.getQueryState(feedKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(targetsKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryData(feedKey)).toStrictEqual(loaded);
  });
});
