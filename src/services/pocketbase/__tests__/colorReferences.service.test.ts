import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ColorReferencesService } from '../colorReferences.service';

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  token: vi.fn(),
  getURL: vi.fn(),
  getList: vi.fn(),
}));
vi.mock('@/lib/pocketbase', () => ({
  pb: {
    send: mocks.send,
    files: { getToken: mocks.token, getURL: mocks.getURL },
    collection: () => ({ getList: mocks.getList }),
    filter: (raw: string, params: Record<string, string>) =>
      raw.replace(/\{:(\w+)\}/g, (_match, name: string) => `'${params[name]}'`),
  },
}));
vi.mock('@/services/auth', () => ({ getCurrentUserId: () => 'owner' }));

beforeEach(() => vi.clearAllMocks());

describe('color reference restore results', () => {
  it('does not invent a count when an older hook omits restore bookkeeping', async () => {
    mocks.send.mockResolvedValue({ reference: { id: 'restored' } });
    await expect(
      ColorReferencesService.restore(
        'page',
        'owner',
        { action: 'restore', notes: '', files: [], restoreKey: 'archive' },
        'strip'
      )
    ).rejects.toThrow('confirm the restored photos');
  });
});

describe('color reference kinds', () => {
  it.each(['strip', 'swatch'] as const)('reads only the %s reference for a page', async kind => {
    mocks.getList.mockResolvedValue({ items: [] });
    await ColorReferencesService.get('page', 'owner', kind);
    expect(mocks.getList).toHaveBeenCalledWith(1, 1, {
      filter: `page = 'page' && user = 'owner' && kind = '${kind}'`,
    });
  });

  it.each(['strip', 'swatch'] as const)('sends the %s kind with every change', async kind => {
    mocks.send.mockResolvedValue({ reference: null });
    await ColorReferencesService.save(
      'page',
      'owner',
      { action: 'remove', filename: 'a.jpg' },
      kind
    );
    mocks.send.mockResolvedValue({ reference: { id: 'r' }, addedPhotoCount: 0 });
    await ColorReferencesService.restore(
      'page',
      'owner',
      { action: 'restore', notes: '', files: [], restoreKey: 'archive' },
      kind
    );
    for (const [, options] of mocks.send.mock.calls)
      expect((options.body as FormData).get('kind')).toBe(kind);
  });
});
