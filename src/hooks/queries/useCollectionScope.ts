import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { resolveCollections } from '@/services/pocketbase/collectionScope.service';
import { collectionsEnabled } from '@/features/collections/flags';
import { queryFreshness } from './shared/queryUtils';

export function useCollectionScope(value: string[] | null) {
  const user = useAuth().user?.id ?? '';
  const ids = [...new Set(value)].sort();
  const scoped = ids.length > 0;
  const enabled = !!user && collectionsEnabled();
  const result = useQuery({
    queryKey: ['collections', user, 'selection', ids],
    queryFn: ({ signal }) => resolveCollections(user, ids, signal),
    enabled: scoped && enabled,
    retry: false,
    ...queryFreshness('activity'),
    refetchOnWindowFocus: 'always',
  });
  const available = enabled && result.isSuccess ? result.data : [];
  const missing = scoped && result.isSuccess && available.length !== ids.length;
  return {
    collections: missing ? [] : available,
    remaining: missing ? available.map(item => item.id) : null,
    isPending: scoped && enabled && result.isPending,
    isError: scoped && (!enabled || result.isError || missing),
    isFetching: scoped && result.isFetching,
    refetch: async () => {
      if (!scoped) return value === null;
      if (!enabled) return false;
      const fresh = await result.refetch();
      return fresh.isSuccess && fresh.data.length === ids.length;
    },
  };
}
