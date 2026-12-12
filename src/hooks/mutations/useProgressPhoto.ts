import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/queries/queryKeys';
import {
  copyProgressPhoto,
  type ProgressPhotoSelection,
} from '@/services/pocketbase/progressPhoto.service';
import { invalidateStatsQueries } from './statsInvalidation';

export function useProgressPhoto(kind: 'kit' | 'page', id: string) {
  const client = useQueryClient();
  return useMutation({
    meta: { label: 'copy_progress_photo' },
    mutationFn: (selection: ProgressPhotoSelection) => copyProgressPhoto(kind, id, selection),
    retry: false,
    onSettled: () => {
      invalidateStatsQueries(client, kind === 'kit' ? 'diamond' : 'coloring');
      const keys =
        kind === 'kit'
          ? [
              queryKeys.projects.detail(id),
              queryKeys.projects.lists(),
              queryKeys.progressNotes.list(id),
            ]
          : [queryKeys.coloring.pages.all, queryKeys.coloring.pageProgressNotes.list(id)];
      return Promise.all(
        [...keys, queryKeys.notesFeed.lists()].map(queryKey =>
          client.invalidateQueries({ queryKey })
        )
      );
    },
  });
}
