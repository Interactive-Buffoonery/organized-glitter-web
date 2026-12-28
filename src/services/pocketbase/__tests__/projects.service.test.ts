/**
 * Tests for ProjectsService
 * Covers: filter construction, search modes, status counts, pagination,
 * record transformation, ownership checks, CRUD operations
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsService } from '../projects.service';

const pbMock = vi.hoisted(() => {
  const createListResult = (items: unknown[] = [], totalItems?: number) => ({
    page: 1,
    perPage: Math.max(items.length, 1),
    totalItems: totalItems ?? items.length,
    totalPages: items.length > 0 ? 1 : 0,
    items,
  });

  const collectionMethods = {
    getOne: vi.fn(),
    getList: vi.fn().mockResolvedValue(createListResult()),
    getFullList: vi.fn().mockResolvedValue([]),
    getFirstListItem: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn().mockResolvedValue(true),
  };

  return {
    pb: {
      collection: vi.fn(() => collectionMethods),
      send: vi.fn(),
      filter: vi.fn((expr: string, params?: Record<string, unknown>) => {
        // Return a string that embeds param values for testability
        if (!params) return expr;
        let result = expr;
        for (const [key, value] of Object.entries(params)) {
          result = result.replace(`{:${key}}`, String(value));
        }
        return result;
      }),
    },
    collectionMethods,
    createListResult,
    reset: () => {
      Object.values(collectionMethods).forEach(m => m.mockReset());
      collectionMethods.getList.mockResolvedValue(createListResult());
      collectionMethods.getFullList.mockResolvedValue([]);
      collectionMethods.delete.mockResolvedValue(true);
      pbMock.pb.send.mockReset();
    },
  };
});

vi.mock('@/lib/pocketbase', () => ({ pb: pbMock.pb }));
vi.mock('@/services/auth', () => ({
  isAuthenticated: vi.fn(() => true),
  getCurrentUserId: vi.fn(() => 'user-123'),
}));
vi.mock('@/utils/logger', () => ({
  createLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    criticalError: vi.fn(),
  }),
  batchApiLogger: {
    startBatchOperation: vi.fn(() => 'batch-1'),
    endBatchOperation: vi.fn(),
  },
}));

describe('ProjectsService', () => {
  let service: ProjectsService;

  beforeEach(() => {
    pbMock.reset();
    service = new ProjectsService({ enablePerformanceLogging: false });
  });

  // ── Status counts ─────────────────────────────────────────────────

  describe('getBatchStatusCounts()', () => {
    it('filters by userId', async () => {
      pbMock.collectionMethods.getFullList.mockResolvedValue([]);

      await service.getBatchStatusCounts({ userId: 'user-456' });

      const callArgs = pbMock.collectionMethods.getFullList.mock.calls[0][0];
      expect(callArgs.filter).toContain('user-456');
    });
  });

  // ── Record transformation ─────────────────────────────────────────

  describe('getProjects(): record transformation', () => {
    it('preserves related company and artist IDs when their names are unavailable', async () => {
      pbMock.collectionMethods.getList.mockResolvedValue(
        pbMock.createListResult([
          {
            id: 'project-1',
            user: 'user-123',
            title: 'Aurora Wolves',
            company: 'company-1',
            artist: 'artist-1',
          },
        ])
      );

      const result = await service.getProjects({
        filters: { userId: 'user-123' },
        sort: { field: 'last_updated', direction: 'desc' },
        page: 1,
        pageSize: 25,
      });

      expect(result.projects).toMatchObject([
        {
          companyId: 'company-1',
          artistId: 'artist-1',
          company: undefined,
          artist: undefined,
        },
      ]);
    });

    it.each([
      { page: 1, searchAllFields: false, count: 25 },
      { page: 2, searchAllFields: true, count: 2 },
      { page: 999, searchAllFields: true, count: 0 },
    ])('returns the full search total on page $page', async ({ page, searchAllFields, count }) => {
      // PocketBase omits both counts when the caller skips the count query.
      pbMock.collectionMethods.getList.mockImplementationOnce(async (_, perPage, options) => ({
        page,
        perPage,
        totalItems: options.skipTotal ? -1 : 27,
        totalPages: options.skipTotal ? -1 : 2,
        items: Array.from({ length: count }, (_, i) => ({
          id: `project-${i}`,
          user: 'user-123',
          title: `Sparkle ${i}`,
        })),
      }));

      const result = await service.getProjects({
        filters: { userId: 'user-123', searchTerm: 'sparkle', searchAllFields },
        sort: { field: 'last_updated', direction: 'desc' },
        page,
        pageSize: 25,
      });

      expect(result.totalItems).toBe(27);
      expect(result.totalPages).toBe(2);
      expect(pbMock.collectionMethods.getList).toHaveBeenCalledTimes(1);
    });

    it.each([
      { count: 100, totalPages: 3 },
      { count: 2, totalPages: 2 },
    ])(
      'reports the last page to load for a skipped count with $count items',
      async ({ count, totalPages }) => {
        // PocketBase returns -1 for both totals when the preview skips the count.
        pbMock.collectionMethods.getList.mockResolvedValueOnce({
          page: 2,
          perPage: 100,
          totalItems: -1,
          totalPages: -1,
          items: Array.from({ length: count }, (_, i) => ({
            id: `project-${i}`,
            user: 'user-123',
            title: `Sparkle ${i}`,
          })),
        });

        const result = await service.getProjects({
          filters: { userId: 'user-123' },
          sort: { field: 'last_updated', direction: 'desc' },
          page: 2,
          pageSize: 100,
          skipTotal: true,
        });

        expect(result.totalPages).toBe(totalPages);
        expect(pbMock.collectionMethods.getList).toHaveBeenCalledWith(
          2,
          100,
          expect.objectContaining({ skipTotal: true })
        );
      }
    );
  });

  describe('getProjects(): filter construction', () => {
    it('groups deep-search OR clauses so user and status filters still apply', async () => {
      pbMock.collectionMethods.getList.mockResolvedValue(pbMock.createListResult([], 0));

      await service.getProjects({
        filters: {
          userId: 'user-123',
          status: 'progress',
          searchTerm: 'sparkle',
          searchAllFields: true,
        },
        sort: { field: 'last_updated', direction: 'desc' },
        page: 1,
        pageSize: 20,
      });

      const opts = pbMock.collectionMethods.getList.mock.calls[0][2];
      expect(opts.filter).toContain('user = user-123 && status = progress');
      expect(opts.filter).toContain(
        '(title ~ %sparkle% || general_notes ~ %sparkle% || source_url ~ %sparkle%)'
      );
    });
  });

  // ── CRUD with ownership checks ────────────────────────────────────

  describe('update()', () => {
    it('throws permission error when user does not own the project', async () => {
      pbMock.collectionMethods.getOne.mockResolvedValue({ id: 'proj-1', user: 'other-user' });

      try {
        await service.update('proj-1', { status: 'completed' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toMatchObject({
          type: 'permission',
          message: expect.stringContaining('permission'),
        });
      }
    });
  });

  describe('updateWithCurrent()', () => {
    it('guards a date change with the revision read alongside the saved dates', async () => {
      const current = { id: 'proj-1', user: 'user-123', date_started: '2026-03-01', revision: 7 };
      pbMock.collectionMethods.getOne.mockResolvedValue(current);
      pbMock.collectionMethods.update.mockResolvedValue({
        ...current,
        date_completed: '2026-03-05',
        revision: 8,
      });

      const saved = await service.updateWithCurrent('proj-1', ['date_started'], async () => ({
        date_completed: '2026-03-05',
      }));

      expect(pbMock.collectionMethods.getOne).toHaveBeenCalledWith('proj-1', {
        fields: expect.stringMatching(/(?:^|,)revision(?:,|$)/),
      });
      expect(pbMock.collectionMethods.update).toHaveBeenCalledWith(
        'proj-1',
        { date_completed: '2026-03-05' },
        { headers: { 'X-OG-Expected-Revision': '7' } }
      );
      expect(saved.revision).toBe(8);
    });

    it('refuses to save a date when the server omitted the revision', async () => {
      pbMock.collectionMethods.getOne.mockResolvedValue({ id: 'proj-1', user: 'user-123' });

      await expect(
        service.updateWithCurrent('proj-1', ['date_started'], async () => ({
          date_completed: '2026-03-05',
        }))
      ).rejects.toThrow(/revision/i);
      expect(pbMock.collectionMethods.update).not.toHaveBeenCalled();
    });

    it('does not build or write when the saved project has another owner', async () => {
      pbMock.collectionMethods.getOne.mockResolvedValue({ id: 'proj-1', user: 'other-user' });
      const buildData = vi.fn(async () => ({ status: 'completed' }));

      await expect(
        service.updateWithCurrent('proj-1', ['status'], buildData)
      ).rejects.toMatchObject({
        type: 'permission',
      });

      expect(buildData).not.toHaveBeenCalled();
      expect(pbMock.collectionMethods.update).not.toHaveBeenCalled();
    });
  });

  describe('deleteProject()', () => {
    it('throws permission error when user does not own the project', async () => {
      pbMock.collectionMethods.getOne.mockResolvedValue({ id: 'proj-1', user: 'other-user' });

      try {
        await service.deleteProject('proj-1');
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toMatchObject({
          type: 'permission',
          message: expect.stringContaining('permission'),
        });
      }
    });
  });
});
