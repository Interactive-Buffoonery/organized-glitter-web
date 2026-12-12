import { expect, it } from 'vitest';
import type { NotesFeedItem } from '@/hooks/queries/useNotesFeed';
import type { MarkdownString } from '@/types/markdown';
import { selectNotes } from './noteArchive';

it('searches past the first page while respecting the selected source and photo filter', () => {
  const notes: NotesFeedItem[] = Array.from({ length: 33 }, (_, index) => ({
    id: String(index),
    kind: 'diamond',
    craftBadgeLabel: 'Diamond Painting',
    date: '2026-01-01',
    createdAt: '2026-01-01',
    source: { id: index === 30 ? 'other' : 'kit', title: 'Sunset', detailUrl: '/projects/kit' },
    imageUrl: index === 31 ? undefined : '/photo.jpg',
    content: (index >= 30 ? 'Pink **clouds**' : 'Water') as MarkdownString,
  }));
  const filters = { sourceKey: 'diamond:kit', year: 'all', photosOnly: true, search: ' CLOUDS ' };
  expect(selectNotes(notes, filters).map(note => note.id)).toEqual(['32']);
});
