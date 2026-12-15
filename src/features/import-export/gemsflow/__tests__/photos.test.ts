import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';

import { sha256Bytes } from '../../archive/v3/canonical';
import { openGemsFlowPhotos } from '../photos';
import type { GemsFlowPhoto } from '../reader';

// All fixture data is invented.
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);

async function zipOf(files: Record<string, string | Uint8Array>) {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) zip.file(name, content);
  return new Blob([await zip.generateAsync({ type: 'uint8array' })]);
}

const photoAt = (path: string): GemsFlowPhoto => ({
  itemId: 'cover-1',
  kitItemId: 'kit-1',
  kind: 'cover',
  path,
});

describe('openGemsFlowPhotos', () => {
  it('hashes the whole ZIP and reads one photo as an image file', async () => {
    const zip = await zipOf({ 'photos/moon-fox.JPG': JPEG, 'projects.csv': 'Project ID\np1' });
    const photos = await openGemsFlowPhotos(zip);

    expect(photos.sha256).toBe(sha256Bytes(new Uint8Array(await zip.arrayBuffer())));
    const file = await photos.read(photoAt('photos/moon-fox.JPG'));
    expect(file.name).toBe('moon-fox.JPG');
    expect(file.type).toBe('image/jpeg');
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(JPEG);
  });

  it('accepts a retry of the same ZIP and refuses a different one', async () => {
    const original = await zipOf({ 'photos/a.png': JPEG });
    const { sha256 } = await openGemsFlowPhotos(original);

    await expect(openGemsFlowPhotos(original, sha256)).resolves.toMatchObject({ sha256 });
    const other = await zipOf({ 'photos/a.png': JPEG, 'extra.txt': 'changed' });
    await expect(openGemsFlowPhotos(other, sha256)).rejects.toMatchObject({ code: 'changed' });
  });

  it.each([
    ['a missing entry', 'photos/absent.jpg'],
    ['an entry JSZip renamed from a parent path', 'evil.jpg'],
    ['a non-image entry', 'notes.txt'],
    ['a folder', 'photos/'],
  ])('refuses %s', async (_label, path) => {
    const zip = await zipOf({
      'photos/a.jpg': JPEG,
      'notes.txt': 'hello',
      'photos/../evil.jpg': JPEG,
    });
    const photos = await openGemsFlowPhotos(zip);
    await expect(photos.read(photoAt(path))).rejects.toMatchObject({ code: 'missing_photo' });
  });

  it('refuses a file that is not a ZIP', async () => {
    await expect(openGemsFlowPhotos(new Blob(['not a zip']))).rejects.toMatchObject({
      code: 'wrong_type',
    });
  });
});
