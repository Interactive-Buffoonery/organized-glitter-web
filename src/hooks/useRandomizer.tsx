import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';
import { useCallback } from 'react';
import { useAddColoringPageProgressNoteMutation } from '@/hooks/mutations/coloring/useColoringPageProgressNotes';
import { useCreateSpin } from '@/hooks/mutations/useCreateSpin';
import { useAddProgressNoteMutation } from '@/hooks/mutations/useProjectDetailMutations';
import { useSaveRandomizerNextUp } from '@/hooks/mutations/useSaveRandomizerNextUp';
import { useUpdateSpinMetadata } from '@/hooks/mutations/useUpdateSpinMetadata';
import { useRandomizerNextUp } from '@/hooks/queries/useRandomizerNextUp';
import { useSpinHistoryCount } from '@/hooks/queries/useSpinHistoryCount';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { useRandomizerSession } from '@/features/randomizer/session/useRandomizerSession';
import { RandomizerTargetsService } from '@/services/pocketbase/randomizerTargets.service';
import { getCurrentDateInUserTimezone } from '@/utils/date/timezoneUtils';
import type { MarkdownString } from '@/types/markdown';
import type { NextUpOrder, RandomizerTarget } from '@/types/randomizer';
import {
  nextUpKey,
  toggleLegacyNextUp,
  toggleNextUp,
  visibleNextUp,
} from '@/features/randomizer/nextUp';
import { orderHomePins } from '@/features/overview/homePins';

export const useRandomizer = () => {
  const { user } = useAuth();
  const userTimezone = useUserTimezone();
  const {
    diamond_painting: canUseDiamond,
    coloring_books: canUseColoring,
    isLoading: isLoadingVerticals,
  } = useEnabledVerticals(user?.id);
  const { data: totalSpinCount = 0 } = useSpinHistoryCount({
    userId: user?.id,
    enabled: !!user?.id,
  });
  const nextUp = useRandomizerNextUp(user?.id);

  const createSpinMutation = useCreateSpin();
  const save = useSaveRandomizerNextUp(user?.id);
  const updateSpinMetadataMutation = useUpdateSpinMetadata();
  const addProgressNoteMutation = useAddProgressNoteMutation();
  const addColoringPageProgressNoteMutation = useAddColoringPageProgressNoteMutation();

  const session = useRandomizerSession({
    userId: user?.id,
    canUseDiamond,
    canUseColoring,
    isLoadingVerticals,
    createSpin: createSpinMutation.mutateAsync,
    updateSpinMetadata: updateSpinMetadataMutation.mutateAsync,
    listColoringPageTargets: RandomizerTargetsService.listColoringPageTargets,
  });
  const { lastSpinResult, sectionDraft } = session;

  const getDefaultDiamondProgressNote = useCallback(() => {
    if (!lastSpinResult || lastSpinResult.targetType !== 'diamond_project') return '';

    const content = [`The randomizer picked this diamond art project: ${lastSpinResult.title}`];

    if (sectionDraft?.kind === 'number') {
      content.push('', `Section number: ${sectionDraft.number}`);
    } else if (sectionDraft) {
      content.push('', `Section size: ${sectionDraft.widthCm} x ${sectionDraft.heightCm} cm`);

      if (sectionDraft.estimatedDiamonds) {
        content.push(
          `Estimated diamonds (approx.): ${sectionDraft.estimatedDiamonds.toLocaleString()}`
        );
      }
    }

    return content.join('\n');
  }, [lastSpinResult, sectionDraft]);

  const saveDiamondProgressNote = useCallback(
    async (content: string) => {
      if (!lastSpinResult || lastSpinResult.targetType !== 'diamond_project') return;

      const noteContent = content.trim();
      if (!noteContent) return;

      await addProgressNoteMutation.mutateAsync({
        projectId: lastSpinResult.id,
        noteData: {
          date: getCurrentDateInUserTimezone(userTimezone),
          content: noteContent as MarkdownString,
        },
      });
    },
    [addProgressNoteMutation, lastSpinResult, userTimezone]
  );

  const getDefaultRandomizerNote = useCallback(() => {
    if (!lastSpinResult) return '';

    if (lastSpinResult.targetType === 'coloring_page') {
      return `The randomizer picked this page: ${[lastSpinResult.title, lastSpinResult.subtitle].filter(Boolean).join(', ')}`;
    }

    return '';
  }, [lastSpinResult]);

  const saveRandomizerNote = useCallback(
    async (content: string) => {
      if (!lastSpinResult || lastSpinResult.targetType !== 'coloring_page') return;

      const pageId = lastSpinResult.selectedMetadata.coloringPage;
      if (typeof pageId !== 'string' || pageId.length === 0) return;

      const nextNote = content.trim();
      if (!nextNote) return;

      await addColoringPageProgressNoteMutation.mutateAsync({
        pageId,
        noteData: {
          date: getCurrentDateInUserTimezone(userTimezone),
          content: nextNote as MarkdownString,
        },
      });
    },
    [addColoringPageProgressNoteMutation, lastSpinResult, userTimezone]
  );

  const canSaveRandomizerNote = lastSpinResult?.targetType === 'coloring_page';
  const canPickRandomPageFromBook =
    session.collectionIds === null && lastSpinResult?.targetType === 'coloring_book';
  const order =
    save.isPending && save.variables.userId === user?.id ? save.variables.next : nextUp.data;
  const keys =
    order?.version === 1 ? Object.values(order.targets).map(nextUpKey) : (order?.pins ?? []);
  const replacesNextUp =
    order?.version === 1 && Boolean(lastSpinResult && order.targets[lastSpinResult.mode]);
  const enabledKeys = keys.filter(key =>
    key.startsWith('diamond_project:') ? canUseDiamond : canUseColoring
  );
  const pinIds = [...enabledKeys].sort();
  const pinned = useQuery({
    queryKey: [...queryKeys.randomizerTargets.all, user?.id, 'pins', pinIds],
    queryFn: ({ signal }) => RandomizerTargetsService.listPinnedTargets(user!.id, pinIds, signal),
    enabled: Boolean(user?.id) && !isLoadingVerticals && enabledKeys.length > 0,
    ...queryFreshness('interactive'),
    refetchOnMount: 'always',
    placeholderData: (previous, query) => (query?.queryKey[1] === user?.id ? previous : undefined),
  });
  const randomizerNextUp = visibleNextUp(enabledKeys, session.availableTargets, pinned.data);
  const activeNextUpTarget =
    lastSpinResult && keys.includes(nextUpKey(lastSpinResult)) ? lastSpinResult : null;
  const canSaveNextUp =
    session.collectionIds === null ||
    (lastSpinResult !== null &&
      session.selectedTargets.some(
        target => target.id === lastSpinResult.id && target.targetType === lastSpinResult.targetType
      ));

  function saveNextUp(next: NextUpOrder) {
    if (user && nextUp.isSuccess && !nextUp.isFetching && !save.isPending) {
      save.mutate({ userId: user.id, previous: nextUp.data, next });
    }
  }

  function toggleNextUpTarget(target: RandomizerTarget) {
    if (!order) return;
    saveNextUp(
      order.version === 1
        ? toggleLegacyNextUp(order, target)
        : { version: 2, pins: toggleNextUp(keys, target) }
    );
  }

  function reorderNextUp(visible: string[]) {
    if (order?.version === 2) saveNextUp({ version: 2, pins: orderHomePins(keys, visible) });
  }

  return {
    ...session,
    canUseDiamond,
    canUseColoring,
    randomizerNextUp,
    nextUpFailed: nextUp.isError || pinned.isError,
    retryNextUp: pinned.isError ? pinned.refetch : nextUp.refetch,
    activeNextUpTarget,
    stats: { ...session.stats, recentSpins: totalSpinCount },
    isLoading: session.isLoadingTargets,
    isLoadingProjects: session.isLoadingTargets,
    isCreatingSpin: createSpinMutation.isPending,
    isSavingNextUp: !nextUp.isSuccess || nextUp.isFetching || save.isPending,
    isSavingProgressNote: addProgressNoteMutation.isPending,
    isSavingRandomizerNote: addColoringPageProgressNoteMutation.isPending,
    toggleNextUpTarget,
    reorderNextUp: order?.version === 2 ? reorderNextUp : undefined,
    replacesNextUp,
    saveDiamondProgressNote,
    saveRandomizerNote,
    canSaveRandomizerNote,
    canSaveNextUp,
    canPickRandomPageFromBook,
    getDefaultRandomizerNote,
    getDefaultDiamondProgressNote,
  };
};
