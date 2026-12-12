import { describe, expect, it, vi } from 'vitest';
import {
  ALBUM_LIMIT,
  buildArchiveCurrentCover,
  buildCoverAlbumUpdate,
} from '@/features/project-cover-album/coverAlbumCommands';

const fileNamed = (name: string) => new File(['x'], name, { type: 'image/jpeg' });
const fetchFile = vi.fn(async (filename: string) => fileNamed(filename));
const fullAlbum = Array.from({ length: ALBUM_LIMIT }, (_, i) => `old_${i}.jpg`);

describe('buildCoverAlbumUpdate', () => {
  it('moves the current cover into the album when replacing it', async () => {
    const file = fileNamed('new.jpg');
    const update = await buildCoverAlbumUpdate(
      { type: 'replace-cover', file },
      { image: 'cover.jpg', album: [] },
      fetchFile
    );
    expect(update.image).toBe(file);
    expect((update['album+'] as File[]).map(f => f.name)).toEqual(['cover.jpg']);
    expect(update['album-']).toBeUndefined();
  });

  it('adds no album photo when there was no cover', async () => {
    const file = fileNamed('new.jpg');
    const update = await buildCoverAlbumUpdate(
      { type: 'replace-cover', file },
      { image: '', album: [] },
      fetchFile
    );
    expect(update).toEqual({ image: file });
  });

  it.each([
    { type: 'replace-cover', file: fileNamed('new.jpg') },
    { type: 'add-photo', file: fileNamed('extra.jpg') },
    { type: 'remove-cover', keepInAlbum: true },
  ] as const)('rejects $type when preserving the cover would exceed capacity', async command => {
    await expect(
      buildCoverAlbumUpdate(command, { image: 'cover.jpg', album: fullAlbum }, fetchFile)
    ).rejects.toThrow(/Remove a photo from the album/);
  });

  it('swaps an album photo with the cover', async () => {
    const update = await buildCoverAlbumUpdate(
      { type: 'set-cover', filename: 'old_1.jpg' },
      { image: 'cover.jpg', album: ['old_1.jpg'] },
      fetchFile
    );
    expect((update.image as File).name).toBe('old_1.jpg');
    expect(update['album-']).toEqual(['old_1.jpg']);
    expect((update['album+'] as File[]).map(f => f.name)).toEqual(['cover.jpg']);
  });

  it('swaps without dropping a photo when the album is full', async () => {
    const update = await buildCoverAlbumUpdate(
      { type: 'set-cover', filename: 'old_5.jpg' },
      { image: 'cover.jpg', album: fullAlbum },
      fetchFile
    );
    expect(update['album-']).toEqual(['old_5.jpg']);
  });

  it('rejects setting a photo that is not in the album', async () => {
    await expect(
      buildCoverAlbumUpdate(
        { type: 'set-cover', filename: 'gone.jpg' },
        { image: 'cover.jpg', album: [] },
        fetchFile
      )
    ).rejects.toThrow(/no longer in the album/);
  });

  it('deletes an album photo', async () => {
    const update = await buildCoverAlbumUpdate(
      { type: 'delete-photo', filename: 'old_1.jpg' },
      { image: 'cover.jpg', album: ['old_1.jpg'] },
      fetchFile
    );
    expect(update).toEqual({ 'album-': ['old_1.jpg'] });
  });

  it('adds a photo without touching the cover', async () => {
    const file = fileNamed('extra.jpg');
    const update = await buildCoverAlbumUpdate(
      { type: 'add-photo', file },
      { image: 'cover.jpg', album: [] },
      fetchFile
    );
    expect(update).toEqual({ 'album+': [file] });
  });

  it('removes the cover and keeps it in the album when asked', async () => {
    const update = await buildCoverAlbumUpdate(
      { type: 'remove-cover', keepInAlbum: true },
      { image: 'cover.jpg', album: [] },
      fetchFile
    );
    expect(update.image).toBe('');
    expect((update['album+'] as File[]).map(f => f.name)).toEqual(['cover.jpg']);
  });

  it('removes the cover and deletes it when asked', async () => {
    const update = await buildCoverAlbumUpdate(
      { type: 'remove-cover', keepInAlbum: false },
      { image: 'cover.jpg', album: [] },
      fetchFile
    );
    expect(update).toEqual({ image: '' });
  });
});

describe('buildArchiveCurrentCover', () => {
  it('rejects archiving a saved cover into a full album during a project edit', async () => {
    await expect(
      buildArchiveCurrentCover({ image: 'cover.jpg', album: fullAlbum }, async () => {
        throw new Error('Cover download unavailable');
      })
    ).rejects.toThrow(/Remove a photo from the album/);
  });

  it('returns nothing without a cover', async () => {
    expect(await buildArchiveCurrentCover({ image: '', album: [] }, fetchFile)).toEqual({});
  });
});
