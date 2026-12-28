import { useCallback } from 'react';
import type { ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import {
  useUpdateColoringPage,
  type ColoringPageCommand,
  type ColoringPageMutationSurface,
} from '@/hooks/mutations/coloring/useUpdateColoringPage';
import { hasErrorStatus } from '@/services/errors';
import { notify } from '@/lib/notifications';

interface ColoringPageCommandFailureOptions {
  failureTitle: string;
  fallbackDescription?: string;
}

export interface UseColoringPageCommandExecutorResult {
  isPending: boolean;
  pendingCommand?: ColoringPageCommand['type'];
  execute: (
    pageId: string,
    command: ColoringPageCommand,
    options: ColoringPageCommandFailureOptions
  ) => Promise<ColoringPageDTO | null>;
}

export function useColoringPageCommandExecutor(
  surface?: ColoringPageMutationSurface
): UseColoringPageCommandExecutorResult {
  const { mutateAsync, isPending, variables } = useUpdateColoringPage(surface);

  const execute = useCallback(
    async (
      pageId: string,
      command: ColoringPageCommand,
      { failureTitle, fallbackDescription = 'Please try again.' }: ColoringPageCommandFailureOptions
    ) => {
      try {
        return await mutateAsync({
          pageId,
          command,
          ...(command.type === 'set-status' &&
            command.expectedUpdatedAt && { expectedUpdatedAt: command.expectedUpdatedAt }),
        });
      } catch (error) {
        notify({
          kind: 'error',
          title: failureTitle,
          description:
            command.type === 'set-status' &&
            command.undoOf !== undefined &&
            hasErrorStatus(error, 409)
              ? 'This page changed since you set the status. Your newer edits were kept.'
              : error instanceof Error
                ? error.message
                : fallbackDescription,
        });
        return null;
      }
    },
    [mutateAsync]
  );

  return { isPending, pendingCommand: isPending ? variables?.command.type : undefined, execute };
}
