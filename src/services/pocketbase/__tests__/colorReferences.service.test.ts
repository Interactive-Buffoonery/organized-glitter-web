import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ColorReferencesService } from '../colorReferences.service';

const mocks = vi.hoisted(() => ({ send: vi.fn(), token: vi.fn(), getURL: vi.fn() }));
vi.mock('@/lib/pocketbase', () => ({
  pb: { send: mocks.send, files: { getToken: mocks.token, getURL: mocks.getURL } },
}));
vi.mock('@/services/auth', () => ({ getCurrentUserId: () => 'owner' }));

beforeEach(() => vi.clearAllMocks());

describe('color reference restore results', () => {
  it('does not invent a count when an older hook omits restore bookkeeping', async () => {
    mocks.send.mockResolvedValue({ reference: { id: 'restored' } });
    await expect(
      ColorReferencesService.restore('page', 'owner', {
        action: 'restore',
        notes: '',
        files: [],
        restoreKey: 'archive',
      })
    ).rejects.toThrow('confirm the restored photos');
  });
});

describe('strip photos', () => {
  it('sends the photo field with uploads and removals', async () => {
    mocks.send.mockResolvedValue({ reference: null });
    const file = new File(['x'], 'strip.png', { type: 'image/png' });
    await ColorReferencesService.save('page', 'owner', {
      action: 'photos',
      files: [file],
      requestId: 'request',
      field: 'strip_photos',
    });
    await ColorReferencesService.save('page', 'owner', {
      action: 'remove',
      filename: 'strip.png',
      field: 'strip_photos',
    });
    await ColorReferencesService.save('page', 'owner', { action: 'remove', filename: 'a.png' });
    const bodies = mocks.send.mock.calls.map(([, options]) => options.body as FormData);
    expect(bodies[0].get('field')).toBe('strip_photos');
    expect(bodies[0].getAll('photos')).toEqual([file]);
    expect(bodies[1].get('field')).toBe('strip_photos');
    expect(bodies[2].get('field')).toBeNull();
  });

  it('lists strip photos before swatch photos, tagged by field', async () => {
    mocks.getURL.mockImplementation((_record, filename, options) =>
      options?.thumb ? `${filename}?${options.thumb}` : filename
    );
    const urls = await ColorReferencesService.urls(
      { photos: ['swatch.png'], strip_photos: ['strip.png'] } as never,
      'owner'
    );
    expect(urls.map(({ field, filename, tile }) => ({ field, filename, tile }))).toEqual([
      { field: 'strip_photos', filename: 'strip.png', tile: 'strip.png?640x0' },
      { field: 'photos', filename: 'swatch.png', tile: 'swatch.png?640x0' },
    ]);
  });
});
