import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/hooks/queries/queryKeys';

export const invalidateNotesFeedQueries = (
  queryClient: QueryClient,
  { userId }: { userId?: string } = {}
) => {
  if (userId) {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.notesFeed.forUser(userId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.notesFeed.streak(userId) }),
    ]);
  }

  return queryClient.invalidateQueries({
    queryKey: queryKeys.notesFeed.all,
  });
};
