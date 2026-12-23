import { feedback } from '@/preview/mobile';
import { useCallback } from 'react';

import { useAddColoringPageProgressNoteMutation } from '@/hooks/mutations/coloring/useColoringPageProgressNotes';
import { useAddProgressNoteMutation } from '@/hooks/mutations/useProjectDetailMutations';
import { OverviewService, type NoteTarget } from '@/services/pocketbase/overview.service';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { useAuth } from '@/hooks/useAuth';
import { notifyError } from '@/lib/notifications';
import type { VerticalToggles } from '@/services/pocketbase/dashboardSettings.service';
import type { MarkdownString } from '@/types/markdown';

export interface AddNoteData {
  date: string;
  content: MarkdownString;
  imageFile?: File;
  submissionId?: string;
}

export type NoteTargetRef = Pick<NoteTarget, 'kind' | 'id'>;

export function useAddNoteFlow() {
  const userId = useAuth().user?.id;
  const addDiamondNote = useAddProgressNoteMutation();
  const addColoringNote = useAddColoringPageProgressNoteMutation();
  const { mutateAsync: addDiamondNoteAsync } = addDiamondNote;
  const { mutateAsync: addColoringNoteAsync } = addColoringNote;

  const submitNote = useCallback(
    async (
      target: NoteTargetRef,
      noteData: AddNoteData,
      scope?: {
        collectionIds: string[];
        validateScope?: () => Promise<boolean>;
        verticals?: VerticalToggles;
      }
    ) => {
      if (scope) {
        const session = captureSessionIdentity();
        const eligible =
          userId &&
          (await scope.validateScope?.()) &&
          (await OverviewService.getCollectionNoteTargets(userId, { ...scope, target, page: 1 }))
            .items.length > 0;
        if (!isCurrentSessionIdentity(session)) return false;
        if (!eligible) {
          notifyError('This item is no longer available in the selected collections.');
          return false;
        }
      }
      if (target.kind === 'diamond-project') {
        await addDiamondNoteAsync({ projectId: target.id, noteData });
        feedback('success');
        return true;
      }

      await addColoringNoteAsync({ pageId: target.id, noteData });
      feedback('success');
      return true;
    },
    [addColoringNoteAsync, addDiamondNoteAsync, userId]
  );

  return {
    submitNote,
    isSubmitting: addDiamondNote.isPending || addColoringNote.isPending,
  };
}
