import { useMutation, useQueryClient } from '@tanstack/react-query';
import { betaFeature } from '@/lib/releaseFeatures';
import { notifyError } from '@/lib/notifications';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import {
  captureSessionIdentity,
  isCurrentSessionIdentity,
  type SessionIdentity,
} from '@/services/auth/sessionIdentity';
import {
  kitTime,
  type SessionWrite,
  type ActiveSession,
} from '@/services/pocketbase/kitTime.service';
import type { Project } from '@/types/project';
import type { CanvasGrid } from '@/features/kit-time/sections';

function checkSession(user: string, identity: SessionIdentity) {
  if (
    !betaFeature('og-kit-time') ||
    identity.accountId !== user ||
    !isCurrentSessionIdentity(identity)
  )
    throw new Error('Session changed');
  if (!navigator.onLine) throw new Error('Offline');
}

export function useSessionWrite({ userId, id }: Pick<Project, 'id' | 'userId'>) {
  const client = useQueryClient();
  const zone = useUserTimezone();
  const timers = queryKeys.projects.timers(userId);
  const log = queryKeys.projects.sessions(userId, id);
  return useMutation({
    meta: { label: 'kit_time' },
    networkMode: 'always',
    retry: false,
    mutationFn: async ({ write, identity }: { write: SessionWrite; identity: SessionIdentity }) => {
      checkSession(userId, identity);
      return kitTime.write(userId, id, write);
    },
    onSuccess: async (saved, { write, identity }) => {
      if (!isCurrentSessionIdentity(identity)) return;
      const wasActive =
        write.action !== 'create' && !!write.entry.started_at && !write.entry.ended_at;
      const active =
        saved?.timer && saved.started_at && !saved.ended_at
          ? { ...saved, timer: saved.timer }
          : null;
      if (wasActive || active) {
        await client.cancelQueries({ queryKey: timers });
        if (!isCurrentSessionIdentity(identity)) return;
        client.setQueryData<ActiveSession[]>(timers, current => {
          if (!current) return current;
          const others = current.filter(item => item.project !== id);
          return active ? [...others, active] : others;
        });
      }
      if ((wasActive && (!saved || active)) || (write.action === 'create' && active)) return;
      await Promise.all(
        [
          log,
          queryKeys.projects.detail(id),
          queryKeys.projects.lists(),
          queryKeys.stats.kitReport(userId, 'Time logged', zone),
        ].map(queryKey => client.invalidateQueries({ queryKey }))
      );
    },
    onError: (_, { identity }) => {
      if (!isCurrentSessionIdentity(identity)) return;
      notifyError(
        navigator.onLine
          ? 'Couldn’t confirm the change. Check Sessions before trying again.'
          : 'Reconnect to change this session.'
      );
      for (const queryKey of [timers, log, queryKeys.projects.detail(id)])
        void client.invalidateQueries({ queryKey });
    },
  });
}

export function useGridWrite(project: Project) {
  const client = useQueryClient();
  const detail = queryKeys.projects.detail(project.id);
  return useMutation({
    meta: { label: 'kit_sections' },
    networkMode: 'always',
    retry: false,
    mutationFn: async (grid: CanvasGrid | null) => {
      const identity = captureSessionIdentity();
      checkSession(project.userId, identity);
      const saved = await kitTime.saveGrid(project.id, project.revision ?? 0, grid);
      return { identity, saved };
    },
    onSuccess: async ({ identity, saved }) => {
      if (!isCurrentSessionIdentity(identity)) return;
      await client.cancelQueries({ queryKey: detail });
      if (!isCurrentSessionIdentity(identity)) return;
      client.setQueryData<Project>(detail, current =>
        current?.userId === project.userId && (current.revision ?? 0) <= saved.revision
          ? {
              ...current,
              revision: saved.revision,
              updatedAt: saved.updated,
              canvasSections: saved.canvas_sections ?? undefined,
            }
          : current
      );
      void client.invalidateQueries({ queryKey: queryKeys.projects.lists(), refetchType: 'none' });
    },
    onError: () => {
      if (captureSessionIdentity().accountId !== project.userId) return;
      notifyError(
        navigator.onLine
          ? 'Couldn’t save the grid. Check your sections and try again.'
          : 'Reconnect to change this grid.'
      );
      void client.invalidateQueries({ queryKey: detail });
    },
  });
}
