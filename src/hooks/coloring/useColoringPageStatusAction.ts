import { useCallback } from 'react';
import { useColoringPageCommand } from '@/hooks/coloring/useColoringPageCommand';
import { notifyStatusChanged } from '@/lib/notifications';
import type { ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import type { ColoringPagesStatusOptions as ColoringPageStatus } from '@/types/pocketbase.types';
import type { UseColoringPageCommandExecutorResult } from '@/hooks/coloring/useColoringPageCommandExecutor';
import { getColoringPageStatusLabel } from '@/utils/statusColors';

export interface UseColoringPageStatusActionResult {
  isPending: boolean;
  isSavingStatus: boolean;
  changeStatus: (status: ColoringPageStatus) => Promise<ColoringPageDTO | null>;
}

const FAILURE_TITLE = 'Status update failed';

export function useColoringPageStatusAction(
  page: ColoringPageDTO | null | undefined,
  commandExecutor: UseColoringPageCommandExecutorResult
): UseColoringPageStatusActionResult {
  const runCommand = useColoringPageCommand(commandExecutor);

  const changeStatus = useCallback(
    async (status: ColoringPageStatus) => {
      if (!page || status === page.status) return null;

      const updated = await runCommand(
        page,
        {
          type: 'set-status',
          status,
          ...(status === 'completed' &&
            !page.completedAt && { completedAt: '', expectedUpdatedAt: page.updatedAt }),
        },
        { failureTitle: FAILURE_TITLE }
      );
      if (updated) {
        const restoreDate =
          updated.completedAt !== page.completedAt ||
          (page.status === 'completed' && !page.completedAt);
        notifyStatusChanged(
          getColoringPageStatusLabel(status),
          () => {
            void runCommand(
              updated,
              {
                type: 'set-status',
                status: page.status,
                ...(restoreDate && { completedAt: page.completedAt }),
                undoOf: updated.updatedAt,
              },
              { failureTitle: FAILURE_TITLE }
            );
          },
          updated.id
        );
      }
      return updated;
    },
    [page, runCommand]
  );

  return {
    isPending: commandExecutor.isPending,
    isSavingStatus: commandExecutor.pendingCommand === 'set-status',
    changeStatus,
  };
}
