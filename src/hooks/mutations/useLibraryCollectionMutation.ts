import { useMutation, useQueryClient } from '@tanstack/react-query';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { queryKeys } from '@/hooks/queries/queryKeys';

export function useLibraryCollectionMutation<T>() {
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async (write: () => Promise<T>) => {
      const session = captureSessionIdentity();
      try {
        return await write();
      } finally {
        if (session.accountId && isCurrentSessionIdentity(session)) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['libraryCollections', session.accountId] }),
            queryClient.invalidateQueries({ queryKey: ['collections', session.accountId] }),
            queryClient.resetQueries({ queryKey: queryKeys.notesFeed.forUser(session.accountId) }),
            queryClient.invalidateQueries({ queryKey: queryKeys.noteTargets.all }),
            queryClient.invalidateQueries({ queryKey: queryKeys.randomizerTargets.all }),
          ]);
        }
      }
    },
  });
}
