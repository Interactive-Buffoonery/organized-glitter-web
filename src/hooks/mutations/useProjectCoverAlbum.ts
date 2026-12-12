import { useMutation, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/hooks/queries/queryKeys';
import { projectsService } from '@/services/pocketbase/projects.service';
import type { CoverAlbumCommand } from '@/features/project-cover-album/coverAlbumCommands';
import { invalidateStatsQueries } from './statsInvalidation';

export function useProjectCoverAlbum(projectId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { label: 'project_cover_album' },
    mutationFn: (command: CoverAlbumCommand) =>
      projectsService.updateCoverAlbum(projectId, command),
    onSettled: (_data, _error, command) => {
      const refresh = [
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(projectId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.projects.lists() }),
      ];
      if (command.type !== 'add-photo' && command.type !== 'delete-photo') {
        invalidateStatsQueries(queryClient, 'overview');
        refresh.push(queryClient.invalidateQueries({ queryKey: queryKeys.notesFeed.lists() }));
      }
      return Promise.all(refresh);
    },
    retry: false,
  });
}
