import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { TagService } from '@/services/pocketbase/tags.service';

const tagMutationKey = (projectId?: string | null) => ['projectTags', projectId] as const;

export function useProjectTagsPending(projectId: string) {
  return useIsMutating({ mutationKey: tagMutationKey(projectId) }) > 0;
}

export function useProjectTagMutation(projectId?: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: tagMutationKey(projectId),
    mutationFn: async ({ action, tagId }: { action: 'add' | 'remove'; tagId: string }) => {
      if (!projectId) throw new Error('Missing project for tag change');
      return action === 'add'
        ? TagService.addTagToProject(projectId, tagId)
        : TagService.removeTagFromProject(projectId, tagId);
    },
    onSuccess: async response => {
      if (!projectId || response.status === 'error') return;
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects.lists() });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.projects.detail(projectId),
        exact: true,
      });
    },
  });
}
