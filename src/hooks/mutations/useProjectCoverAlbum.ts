import { useMutation, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/hooks/queries/queryKeys';
import { projectsService } from '@/services/pocketbase/projects.service';
import type { CoverAlbumCommand } from '@/features/project-cover-album/coverAlbumCommands';

export function useProjectCoverAlbum(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { label: 'project_cover_album' },
    mutationFn: (command: CoverAlbumCommand) =>
      projectsService.updateCoverAlbum(projectId, command),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(projectId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.lists() }),
      ]),
    retry: false,
  });
}
