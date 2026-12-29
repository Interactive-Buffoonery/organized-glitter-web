import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BookPublishersService } from '@/services/pocketbase/bookPublishers.service';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { capture } from '@/services/analytics-escape-hatch';
import { AnalyticsEvent } from '@/services/analytics-events';

export function useCreateBookPublisher(
  surface: 'coloring_book_form' | 'manage_lists' = 'coloring_book_form'
) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { label: 'book_publisher_create' },
    mutationFn: (input: { name: string; website_url?: string }) =>
      BookPublishersService.createIfNotExists(input),
    onSuccess: async (_data, variables) => {
      // A first load still in flight would be reused by the refetch and miss the new publisher.
      await queryClient.cancelQueries({ queryKey: queryKeys.coloring.publishers.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.coloring.publishers.all });
      capture(AnalyticsEvent.BOOK_PUBLISHER_CREATED, {
        craft: 'coloring',
        surface,
        has_website_url: Boolean(variables.website_url),
      });
    },
  });
}
