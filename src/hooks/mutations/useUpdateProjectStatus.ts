import { useMutation, useQueryClient } from '@tanstack/react-query';

import { getErrorMessage } from '@/services/errors';
import { projectsService } from '@/services/pocketbase/projects.service';
import { ProjectDTO } from '@/services/types';
import { useAuth } from '@/hooks/useAuth';
import { invalidateNotesFeedQueries } from '@/hooks/queries/notesFeedCache';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { createLogger } from '@/utils/logger';

import type { ChangeProjectStatusInput } from './projectCommands';
import { invalidateStatsQueries } from './statsInvalidation';

const logger = createLogger('useUpdateProjectStatus');

interface MutationContext {
  previousProject?: unknown;
}

export const useUpdateProjectStatus = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation<ProjectDTO, Error, ChangeProjectStatusInput, MutationContext>({
    meta: { label: 'project_status_update' },
    mutationFn: async ({
      projectId,
      nextStatus,
      expectedRevision,
    }: ChangeProjectStatusInput): Promise<ProjectDTO> => {
      logger.debug('Updating project status', { projectId, nextStatus });
      return expectedRevision === undefined
        ? projectsService.update(projectId, { status: nextStatus })
        : projectsService.update(projectId, { status: nextStatus }, expectedRevision);
    },
    onMutate: async ({ projectId, nextStatus }) => {
      if (!user?.id) {
        throw new Error('User not authenticated');
      }

      await queryClient.cancelQueries({
        queryKey: queryKeys.projects.detail(projectId),
      });

      const previousProject = queryClient.getQueryData(queryKeys.projects.detail(projectId));

      if (previousProject) {
        queryClient.setQueryData(queryKeys.projects.detail(projectId), {
          ...(previousProject as Record<string, unknown>),
          status: nextStatus,
        });
      }

      return { previousProject };
    },
    onSuccess: () => {
      invalidateStatsQueries(queryClient, 'diamond');
      void invalidateNotesFeedQueries(queryClient, { userId: user?.id });
      void queryClient.invalidateQueries({ queryKey: queryKeys.noteTargets.all });
    },
    onError: (error, variables, context) => {
      if (context?.previousProject) {
        queryClient.setQueryData(
          queryKeys.projects.detail(variables.projectId),
          context.previousProject
        );
      }

      logger.error('Project status update failed', {
        projectId: variables.projectId,
        nextStatus: variables.nextStatus,
        error: getErrorMessage(error),
      });
    },
    onSettled: (_data, _error, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.lists() });
      return queryClient.invalidateQueries({
        queryKey: queryKeys.projects.detail(variables.projectId),
      });
    },
    retry: false,
  });
};
