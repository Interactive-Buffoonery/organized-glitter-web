import { describe, expect, it } from 'vitest';
import { captureDay, photoNoteId } from './importPhotos';

describe('progress photo import', () => {
  it.each([
    ['2024:02:29 00:03:00', '2024-02-29'],
    ['2025:02:29 12:30:00', undefined],
    ['2025:04:31 10:00:00', undefined],
    ['2025:01:01 24:00:00', undefined],
    [undefined, undefined],
  ])('keeps the camera day or flags %s for review', (timestamp, expected) => {
    expect(captureDay(timestamp)).toBe(expected);
  });

  it('recognizes the same bytes only in the same journal, independent of file name', async () => {
    const first = new File(['one'], 'one.jpg');
    const id = await photoNoteId('kit', 'a', first);
    expect(await photoNoteId('kit', 'a', new File(['one'], 'copy.jpg'))).toBe(id);
    expect(await photoNoteId('kit', 'a', new File(['two'], 'one.jpg'))).not.toBe(id);
    expect(await photoNoteId('kit', 'b', first)).not.toBe(id);
    expect(await photoNoteId('page', 'a', first)).not.toBe(id);
  });
});
