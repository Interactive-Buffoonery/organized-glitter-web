import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from '../queries/queryKeys';

export function invalidateTagQueries(queryClient: QueryClient, id: string) {
  queryClient.invalidateQueries({ queryKey: queryKeys.tags.lists() });
  queryClient.invalidateQueries({ queryKey: queryKeys.tags.detail(id) });
  // Projects can display tags.
  queryClient.invalidateQueries({ queryKey: queryKeys.projects.lists() });
}
