import { describe, expect, it, vi } from 'vitest';
import { Collections } from '@/types/pocketbase.types';
import type { NotesFeedItemDTO } from '@/services/pocketbase/notesFeed.service';
import type { MarkdownString } from '@/types/markdown';

const { getFileUrlMock } = vi.hoisted(() => ({
  getFileUrlMock: vi.fn(
    (record: { id: string; collectionName: string }, filename: string, thumb?: string) =>
      `https://pb.example/api/files/${record.collectionName}/${record.id}/${filename}${thumb ? `?thumb=${thumb}` : ''}`
  ),
}));

vi.mock('@/lib/pocketbase', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/pocketbase')>();
  return {
    ...actual,
    getFileUrl: getFileUrlMock,
  };
});

import { NOTES_FEED_COVER_THUMB, toFeedItem } from '../useNotesFeed';

describe('toFeedItem', () => {
  it('requests a 100x100 PocketBase thumb for source covers while keeping note photos full-size', () => {
    const dto: NotesFeedItemDTO = {
      id: 'diamond:n1',
      craft: 'diamond',
      content: 'Progress update' as MarkdownString,
      date: '2026-05-28',
      createdAt: '2026-05-28T12:00:00.000Z',
      imageFile: {
        collectionName: Collections.ProgressNotes,
        recordId: 'n1',
        filename: 'progress.jpg',
      },
      source: {
        id: 'proj-1',
        title: 'Starry Kit',
        coverFile: {
          collectionName: Collections.Projects,
          recordId: 'proj-1',
          filename: 'cover.jpg',
        },
      },
    };

    const item = toFeedItem(dto);

    expect(NOTES_FEED_COVER_THUMB).toBe('100x100');
    expect(getFileUrlMock).toHaveBeenCalledWith(
      { id: 'proj-1', collectionName: Collections.Projects },
      'cover.jpg',
      '100x100'
    );
    expect(getFileUrlMock).toHaveBeenCalledWith(
      { id: 'n1', collectionName: Collections.ProgressNotes },
      'progress.jpg'
    );
    expect(item.source.coverUrl).toBe(
      'https://pb.example/api/files/projects/proj-1/cover.jpg?thumb=100x100'
    );
    expect(item.imageUrl).toBe('https://pb.example/api/files/progress_notes/n1/progress.jpg');
  });
});
