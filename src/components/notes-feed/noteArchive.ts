import { extractVisibleNoteText } from '@/utils/progressNoteContent';
import type { NotesFeedItem } from '@/hooks/queries/useNotesFeed';

export function noteSourceKey(item: NotesFeedItem) {
  return `${item.kind}:${item.source.id}`;
}

export function noteScope(note: NotesFeedItem) {
  return note.kind === 'diamond'
    ? ({ craft: 'diamond', projectId: note.source.id } as const)
    : ({ craft: 'coloring', sourceId: note.source.id } as const);
}

export function selectNotes(
  items: NotesFeedItem[],
  filters: {
    sourceKey: string;
    year: string;
    photosOnly: boolean;
    search: string;
  }
) {
  const term = filters.search.trim().toLowerCase();
  return items.filter(item => {
    if (filters.sourceKey !== 'all' && noteSourceKey(item) !== filters.sourceKey) return false;
    if (filters.year !== 'all' && !item.date.startsWith(filters.year)) return false;
    if (filters.photosOnly && !item.imageUrl) return false;
    return (
      !term ||
      item.source.title.toLowerCase().includes(term) ||
      extractVisibleNoteText(item.content).toLowerCase().includes(term)
    );
  });
}
