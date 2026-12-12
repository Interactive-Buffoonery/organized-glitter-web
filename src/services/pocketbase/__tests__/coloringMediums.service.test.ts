import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ColoringMediumsService } from '../coloringMediums.service';

const records = vi.hoisted(() => ({
  getFirstListItem: vi.fn(),
  getFullList: vi.fn(),
  create: vi.fn(),
}));

// Capture the outbound collection and payload without writing real coloring records.
vi.mock('@/lib/pocketbase', async () => {
  const { default: PocketBase } = await import('pocketbase');
  return { pb: Object.assign(new PocketBase(), { collection: vi.fn(() => records) }) };
});
// Keep the existing account for owner-scoped creation.
vi.mock('@/services/auth', () => ({
  isAuthenticated: () => true,
  getCurrentUserId: () => 'user-123',
}));

import { pb } from '@/lib/pocketbase';

describe('ColoringMediumsService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    { name: 'Other', type: 'other', brand: '', input: '', count: 0 },
    { name: 'Posca', type: 'acrylic_paint_pen', brand: 'Uni', input: '24', count: 24 },
  ] as const)(
    'saves $type with its numeric color count',
    async ({ name, type, brand, input, count }) => {
      records.getFirstListItem.mockRejectedValue({
        type: 'not_found',
        message: 'not found',
        retryable: false,
      });
      const fields = { name, type, brand, notes: '' };
      const payload = { ...fields, color_count: count, user: 'user-123' };
      records.create.mockResolvedValue({
        ...payload,
        id: 'medium-1',
        created: '2026-01-01',
        updated: '2026-01-01',
      });

      const result = await ColoringMediumsService.createColoringMedium({
        ...fields,
        colorCount: input,
      });

      expect(records.create).toHaveBeenCalledWith(payload);
      expect(result).toMatchObject({ ...fields, id: 'medium-1', colorCount: count });
    }
  );

  it('counts how many of the requested user’s pages use each medium', async () => {
    records.getFullList.mockResolvedValue([
      { mediums: ['pris', 'gel'] },
      { mediums: ['pris'] },
      { mediums: [] },
      {},
    ]);

    await expect(ColoringMediumsService.getMediumUsageCounts('user-456')).resolves.toStrictEqual({
      pris: 2,
      gel: 1,
    });
    expect(pb.collection).toHaveBeenLastCalledWith('coloring_pages');
    expect(records.getFullList).toHaveBeenCalledWith(
      expect.objectContaining({ filter: 'book.user = "user-456"', fields: 'mediums' })
    );
  });
});
