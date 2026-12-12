import { useMemo } from 'react';
import { useNotesFeed } from '@/hooks/queries/useNotesFeed';

export function useNoteArchive(...args: Parameters<typeof useNotesFeed>) {
  const feed = useNotesFeed(...args);
  const items = useMemo(
    () => feed.archive?.data ?? feed.data?.pages.flatMap(page => page.items) ?? [],
    [feed.data, feed.archive?.data]
  );
  return { ...feed, items };
}
