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
  it('loads both kinds for a page in one request without mixing kinds or pages', async () => {
    mocks.getList.mockImplementation(async (_page, _perPage, { filter }: { filter: string }) => ({
      items: filter.includes("'page-1'")
        ? [
            { id: 'swatch-1', kind: 'swatch' },
            { id: 'strip-1', kind: 'strip' },
          ]
        : [{ id: 'swatch-2', kind: 'swatch' }],
    }));
    const found = await Promise.all([
      ColorReferencesService.get('page-1', 'owner', 'strip'),
      ColorReferencesService.get('page-1', 'owner', 'swatch'),
      ColorReferencesService.get('page-2', 'owner', 'strip'),
      ColorReferencesService.get('page-2', 'owner', 'swatch'),
    ]);
    expect(found.map(reference => reference?.id)).toStrictEqual([
      'strip-1',
      'swatch-1',
      undefined,
      'swatch-2',
    ]);
    expect(mocks.getList.mock.calls).toStrictEqual([
      [1, 2, { filter: "page = 'page-1' && user = 'owner'" }],
      [1, 2, { filter: "page = 'page-2' && user = 'owner'" }],
    ]);
  });

  it('asks again after a change, even while an earlier request is still loading', async () => {
    let finishEarlier = (_result: { items: unknown[] }) => {};
    mocks.getList
      .mockReturnValueOnce(new Promise(resolve => (finishEarlier = resolve)))
      .mockResolvedValueOnce({ items: [{ id: 'saved', kind: 'strip' }] });
    const earlier = ColorReferencesService.get('page', 'owner', 'strip');
    mocks.send.mockResolvedValue({ reference: { id: 'saved' } });
    await ColorReferencesService.save(
      'page',
      'owner',
      { action: 'notes', notes: 'new', baselineNotes: '' },
      'strip'
    );
    const later = await ColorReferencesService.get('page', 'owner', 'strip');
    expect(later?.id).toBe('saved');
    finishEarlier({ items: [] });
    await expect(earlier).resolves.toBeNull();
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
