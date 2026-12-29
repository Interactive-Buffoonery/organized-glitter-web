import { createContext, useContext, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { useUpdateProjectStatus } from '@/hooks/mutations/useUpdateProjectStatus';
import { useUpdateColoringPage } from '@/hooks/mutations/coloring/useUpdateColoringPage';
import { notify, notifyStatusChanged } from '@/lib/notifications';
import { feedback } from '@/preview/mobile';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { DashboardSettingsService } from '@/services/pocketbase/dashboardSettings.service';
import { ColoringService } from '@/services/pocketbase/coloring.service';
import { projectsService } from '@/services/pocketbase/projects.service';
import type { OverviewFeedItem } from '@/services/pocketbase/overview.service';
import type { LogMode } from '@/components/overview/HomeRowActions';
import { orderHomePins } from './homePins';

export function useHomePins(userId: string) {
  const client = useQueryClient();
  const queryKey = [...queryKeys.stats.overview(userId), 'pins'];
  const pins = useQuery({
    queryKey,
    queryFn: () => DashboardSettingsService.getHomePins(userId),
    enabled: !!userId,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
  });
  const save = useMutation({
    mutationFn: (next: string[]) =>
      DashboardSettingsService.saveHomePins(userId, pins.data ?? [], next),
    onSuccess: saved => {
      client.setQueryData(queryKey, saved);
      feedback('success');
    },
    onError: () => {
      notify({
        kind: 'error',
        title: 'Could not save pins',
        description: 'Refresh Home and try again.',
      });
    },
    onSettled: () => client.invalidateQueries({ queryKey }),
    retry: false,
  });
  const keys = save.isPending ? save.variables : (pins.data ?? []);
  const canSave = pins.isSuccess && !save.isPending;
  return {
    keys,
    canSave,
    failed: pins.isError,
    retry: pins.refetch,
    toggle(key: string) {
      if (canSave) save.mutate(keys.includes(key) ? keys.filter(k => k !== key) : [key, ...keys]);
    },
    reorder(visible: string[]) {
      if (canSave) save.mutate(orderHomePins(keys, visible));
    },
  };
}

export function useHomeActions(userId: string) {
  const client = useQueryClient();
  const pins = useHomePins(userId);
  const [reveal, setReveal] = useState<string | null>(null);
  const project = useUpdateProjectStatus();
  const page = useUpdateColoringPage();
  const status = useMutation({
    retry: false,
    mutationFn: async ({ item, complete }: { item: OverviewFeedItem; complete: boolean }) => {
      const session = captureSessionIdentity();
      const verify = () => {
        if (!isCurrentSessionIdentity(session) || session.accountId !== userId)
          throw new Error('Account changed');
      };
      verify();
      if (item.kind === 'coloring-page') {
        const before = await ColoringService.getPageById(item.id);
        verify();
        if (before.status !== 'in_progress') throw new Error('Page changed');
        const result = await page.mutateAsync({
          pageId: item.id,
          expectedUpdatedAt: before.updatedAt,
          command: {
            type: 'set-status',
            status: complete ? 'completed' : 'on_hold',
            ...(complete && !before.completedAt && { completedAt: '' }),
          },
        });
        return async () => {
          verify();
          await page.mutateAsync({
            pageId: item.id,
            command: {
              type: 'set-status',
              status: 'in_progress',
              undoOf: result.updatedAt,
              ...(result.completedAt !== before.completedAt && { completedAt: before.completedAt }),
            },
          });
        };
      }
      const before = await projectsService.getOne(item.id);
      verify();
      if (before.status !== 'progress') throw new Error('Project changed');
      const nextStatus = complete ? 'completed' : 'onhold';
      const result = await project.mutateAsync({
        projectId: item.id,
        nextStatus,
        currentStatus: 'progress',
        expectedRevision: before.revision ?? 0,
      });
      if (result.recovered) return undefined;
      return async () => {
        verify();
        const latest = await projectsService.getOne(item.id);
        verify();
        if (latest.updatedAt !== result.updatedAt || latest.status !== nextStatus)
          throw new Error('Project changed');
        await project.mutateAsync({
          projectId: item.id,
          nextStatus: 'progress',
          currentStatus: nextStatus,
          expectedRevision: result.revision ?? 0,
        });
      };
    },
    onSuccess: (undo, { complete, item }) => {
      feedback('success');
      const label = complete ? 'Completed' : 'On hold';
      if (!undo) return notifyStatusChanged(label);
      notifyStatusChanged(
        label,
        () => {
          void undo().catch(() =>
            notify({
              kind: 'error',
              title: 'Could not undo the change',
              description: 'Check the current status in your Library.',
            })
          );
        },
        item.kind === 'coloring-page' ? item.id : undefined
      );
    },
    onError: () => {
      notify({
        kind: 'error',
        title: 'Could not change status',
        description: 'Check the current status and try again.',
      });
      void client.invalidateQueries({ queryKey: queryKeys.stats.overview(userId) });
    },
  });
  return {
    ...pins,
    reveal,
    setReveal,
    busy: status.isPending,
    change(item: OverviewFeedItem, complete: boolean) {
      if (!status.isPending) status.mutate({ item, complete });
    },
  };
}
export const HomeActions = createContext<
  | (ReturnType<typeof useHomeActions> & {
      openLog: (item: OverviewFeedItem, mode: LogMode) => void;
    })
  | null
>(null);
export function useRowActions() {
  const actions = useContext(HomeActions);
  if (!actions) throw new Error('Missing Home actions');
  return actions;
}
