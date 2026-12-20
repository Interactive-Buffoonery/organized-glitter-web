import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import { queryKeys, type NotesFeedQueryParams } from '@/hooks/queries/queryKeys';

type NotesFeedInvalidationOptions = NotesFeedQueryParams & {
  userId?: string;
};

export const invalidateNotesFeedQueries = (
  queryClient: QueryClient,
  options: NotesFeedInvalidationOptions = {}
) => {
  const { userId } = options;
  const key = userId ? queryKeys.notesFeed.forUser(userId) : queryKeys.notesFeed.lists();

  // Refresh from the first page so a new membership or status never reuses a cursor.
  void queryClient.cancelQueries({ queryKey: key });
  queryClient.setQueriesData<InfiniteData<unknown>>(
    {
      queryKey: key,
      predicate: query => Array.isArray((query.state.data as InfiniteData<unknown>)?.pages),
    },
    data =>
      data && data.pages.length > 1
        ? { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) }
        : data
  );

  if (userId) {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: key }),
      queryClient.invalidateQueries({ queryKey: queryKeys.notesFeed.streak(userId) }),
    ]);
  }

  return queryClient.invalidateQueries({
    queryKey: queryKeys.notesFeed.all,
  });
};
