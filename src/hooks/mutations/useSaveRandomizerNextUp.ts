import type { NextUpOrder } from '@/types/randomizer';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { DashboardSettingsService } from '@/services/pocketbase/dashboardSettings.service';
import { notify } from '@/lib/notifications';

interface SaveRandomizerNextUpParams {
  userId: string;
  previous: NextUpOrder;
  next: NextUpOrder;
}

export const useSaveRandomizerNextUp = (userId: string | undefined) => {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ['saveRandomizerNextUp', userId],
    mutationFn: ({ userId, previous, next }: SaveRandomizerNextUpParams) =>
      DashboardSettingsService.saveRandomizerNextUp(userId, previous, next),
    onSuccess: (pins, variables) => {
      client.setQueryData(queryKeys.dashboardSettings.randomizerNextUp(variables.userId), pins);
    },
    onError: () => {
      notify({
        kind: 'error',
        title: 'Could not save Next up',
        description: 'Check the latest order and try again.',
      });
    },
    onSettled: (_, __, variables) =>
      client.invalidateQueries({
        queryKey: queryKeys.dashboardSettings.randomizerNextUp(variables.userId),
      }),
    retry: false,
  });
};
