import { beforeEach, describe, expect, it, vi } from 'vitest';

const pbMock = vi.hoisted(() => {
  const collectionMethods = {
    getOne: vi.fn(),
    getList: vi.fn().mockResolvedValue({
      page: 1,
      perPage: 20,
      totalItems: 0,
      totalPages: 0,
      items: [],
    }),
    getFullList: vi.fn().mockResolvedValue([]),
    getFirstListItem: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn().mockResolvedValue(true),
  };

  return {
    pb: {
      collection: vi.fn(() => collectionMethods),
      filter: vi.fn((expr: string) => expr),
    },
    collectionMethods,
    reset: () => {
      Object.values(collectionMethods).forEach(m => m.mockReset());
      collectionMethods.getFullList.mockResolvedValue([]);
      collectionMethods.getList.mockResolvedValue({
        page: 1,
        perPage: 20,
        totalItems: 0,
        totalPages: 0,
        items: [],
      });
      collectionMethods.delete.mockResolvedValue(true);
    },
  };
});

vi.mock('../base/latestNotes', () => ({ fetchLatestNotes: vi.fn().mockResolvedValue(null) }));

vi.mock('@/lib/pocketbase', () => ({
  pb: pbMock.pb,
  getFileUrl: vi.fn((record: { id: string }, filename: string) =>
    record.id && filename ? `https://files.test/${record.id}/${filename}` : ''
  ),
}));
vi.mock('@/utils/logger', () => ({
  createLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

import { ProgressNotesService } from '../progressNotes.service';

describe('ProgressNotesService', () => {
  beforeEach(() => {
    pbMock.reset();
  });

  describe('listForUser()', () => {
    it('builds paginated filters with optional params and maps expanded project metadata', async () => {
      pbMock.collectionMethods.getList.mockResolvedValue({
        page: 2,
        perPage: 10,
        totalItems: 12,
        totalPages: 2,
        items: [
          {
            id: 'n2',
            project: 'p2',
            content: 'Feed note',
            date: '2024-07-04 00:00:00.000Z',
            image: 'feed.png',
            created: '2024-07-04T01:00:00.000Z',
            updated: '2024-07-04T01:00:00.000Z',
            expand: {
              project: {
                id: 'p2',
                title: 'Fireworks',
                expand: {
                  company: { id: 'c2', name: 'Dreamer Designs' },
                  artist: { id: 'a2', name: 'Artist Two' },
                },
              },
            },
          },
        ],
      });

      const result = await ProgressNotesService.listForUser({
        userId: 'user-123',
        page: 2,
        perPage: 10,
        projectId: 'p2',
        year: 2024,
        hasImage: true,
        cursor: {
          id: 'cursor-note',
          date: '2024-07-04',
          createdAt: '2024-07-04T01:00:00.000Z',
        },
      });

      expect(pbMock.pb.filter).toHaveBeenCalledWith('project.user = {:userId}', {
        userId: 'user-123',
      });
      expect(pbMock.pb.filter).toHaveBeenCalledWith('project = {:projectId}', {
        projectId: 'p2',
      });
      expect(pbMock.pb.filter).toHaveBeenCalledWith('date >= {:startDate} && date <= {:endDate}', {
        startDate: '2024-01-01',
        endDate: '2024-12-31',
      });
      expect(pbMock.pb.filter).toHaveBeenCalledWith('image != {:image}', { image: '' });
      expect(pbMock.pb.filter).toHaveBeenCalledWith(
        '(date < {:cursorDate} || (date = {:cursorDate} && created < {:cursorCreated}) || (date = {:cursorDate} && created = {:cursorCreated} && id < {:cursorId}))',
        {
          cursorDate: '2024-07-04',
          cursorCreated: '2024-07-04T01:00:00.000Z',
          cursorId: 'cursor-note',
        }
      );
      expect(pbMock.collectionMethods.getList).toHaveBeenCalledWith(
        2,
        10,
        expect.objectContaining({
          sort: '-date,-created,-id',
          expand: 'project,project.company,project.artist',
          skipTotal: true,
        })
      );
      expect(result).toEqual({
        page: 2,
        perPage: 10,
        totalItems: 12,
        totalPages: 2,
        items: [
          expect.objectContaining({
            id: 'n2',
            imageUrl: 'https://files.test/n2/feed.png',
            project: {
              id: 'p2',
              title: 'Fireworks',
              company: 'Dreamer Designs',
              artist: 'Artist Two',
            },
          }),
        ],
        nextCursor: {
          id: 'n2',
          date: '2024-07-04 00:00:00.000Z',
          createdAt: '2024-07-04T01:00:00.000Z',
        },
      });
    });
  });
});
