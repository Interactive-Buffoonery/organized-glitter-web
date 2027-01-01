import { useQuery } from '@tanstack/react-query';
import { kitTime } from '@/services/pocketbase/kitTime.service';
import { queryKeys } from './queryKeys';

export function useKitTimers(user: string) {
  return useQuery({
    queryKey: queryKeys.projects.timers(user),
    queryFn: ({ signal }) => kitTime.timers(user, signal),
    enabled: !!user,
    staleTime: 0,
  });
}

export function useKitSessions(user: string, project: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.projects.sessions(user, project),
    queryFn: ({ signal }) => kitTime.list(user, project, signal),
    enabled,
    staleTime: 0,
  });
}
