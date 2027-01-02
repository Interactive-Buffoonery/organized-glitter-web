import { useQuery } from '@tanstack/react-query';
import { kitTime } from '@/services/pocketbase/kitTime.service';
import { queryKeys } from './queryKeys';
import { queryFreshness } from './shared/queryUtils';

export function useKitTimers(user: string) {
  return useQuery({
    queryKey: queryKeys.projects.timers(user),
    queryFn: ({ signal }) => kitTime.timers(user, signal),
    enabled: !!user,
    ...queryFreshness('activity'),
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
  });
}

export function useKitSessions(user: string, project: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.projects.sessions(user, project),
    queryFn: ({ signal }) => kitTime.list(user, project, signal),
    enabled: !!user && enabled,
    ...queryFreshness('activity'),
    refetchOnWindowFocus: 'always',
  });
}
