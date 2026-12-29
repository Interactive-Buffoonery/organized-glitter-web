import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { SessionChangedError } from '@/services/auth/sessionRecovery';
import { invalidateStatsQueries } from './statsInvalidation';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { TagService } from '@/services/pocketbase/tags.service';

const tagMutationKey = (projectId?: string | null) => ['projectTags', projectId] as const;

export function useProjectTagsPending(projectId: string) {
  return useIsMutating({ mutationKey: tagMutationKey(projectId) }) > 0;
}

export function useProjectTagMutation(projectId?: string | null) {
  const queryClient = useQueryClient();
  return async ({ action, tagId }: { action: 'add' | 'remove'; tagId: string }) => {
    if (!projectId) throw new Error('Missing project for tag change');
    const session = captureSessionIdentity();
    const isCurrent = () => isCurrentSessionIdentity(session);
    // The tag is known only at click time. Build the mutation with its own scope
    // so other tags can still save while this link waits for an earlier write.
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationKey: tagMutationKey(projectId),
      scope: { id: JSON.stringify(['projectTags', session.epoch, projectId, tagId]) },
      mutationFn: async () => {
        if (!isCurrent()) throw new SessionChangedError();
        return action === 'add'
          ? TagService.addTagToProject(projectId, tagId, isCurrent)
          : TagService.removeTagFromProject(projectId, tagId, isCurrent);
      },
      onSuccess: async response => {
        if (!isCurrent() || response.status === 'error') return;
        invalidateStatsQueries(queryClient, 'diamond');
        if (action === 'add') {
          for (const key of ['libraryCollections', 'collections'])
            void queryClient.invalidateQueries({ queryKey: [key, session.accountId] });
          void queryClient.invalidateQueries({ queryKey: queryKeys.randomizerTargets.all });
        }
        void queryClient.invalidateQueries({ queryKey: queryKeys.projects.lists() });
        await queryClient.invalidateQueries({
          queryKey: queryKeys.projects.detail(projectId),
          exact: true,
        });
      },
    });
    return mutation.execute(undefined);
  };
}
