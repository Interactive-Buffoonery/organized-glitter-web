import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BookIllustratorsService } from '@/services/pocketbase/bookIllustrators.service';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { capture } from '@/services/analytics-escape-hatch';
import { AnalyticsEvent } from '@/services/analytics-events';

export function useCreateBookIllustrator(
  surface: 'coloring_book_form' | 'manage_lists' = 'coloring_book_form'
) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { label: 'book_illustrator_create' },
    mutationFn: (input: { name: string }) => BookIllustratorsService.createIfNotExists(input),
    onSuccess: async () => {
      // A first load still in flight would be reused by the refetch and miss the new illustrator.
      await queryClient.cancelQueries({ queryKey: queryKeys.coloring.illustrators.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.coloring.illustrators.all });
      capture(AnalyticsEvent.BOOK_ILLUSTRATOR_CREATED, {
        craft: 'coloring',
        surface,
      });
    },
  });
}
