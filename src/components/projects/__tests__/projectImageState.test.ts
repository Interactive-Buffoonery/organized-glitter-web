import { describe, expect, it } from 'vitest';
import {
  imageChangeFields,
  imageChangeFromFields,
  initialProjectImageState,
  transitionProjectImage,
} from '../projectImageState';

describe('project image transitions', () => {
  const file = new File(['photo'], 'photo.jpg');
  it('ignores a late selection after remove', () => {
    const selecting = transitionProjectImage(initialProjectImageState, { type: 'select' });
    const removed = transitionProjectImage(selecting, { type: 'remove', archive: false });
    expect(
      transitionProjectImage(removed, { type: 'selected', id: selecting.selection, file })
    ).toBe(removed);
    expect(removed.change).toEqual({ type: 'remove', archive: false });
    expect(removed.crop.phase).toBe('closed');
  });
  it('ignores remote crop results after replacement', () => {
    const loading = transitionProjectImage(initialProjectImageState, { type: 'load-crop' });
    const selecting = transitionProjectImage(loading, { type: 'select' });
    expect(
      transitionProjectImage(selecting, { type: 'loaded-crop', id: loading.revision, file })
    ).toBe(selecting);
  });
  it('ends a failed remote crop attempt without changing the image', () => {
    const loading = transitionProjectImage(initialProjectImageState, { type: 'load-crop' });
    const failed = transitionProjectImage(loading, { type: 'crop-failed', id: loading.revision });
    expect(failed.crop.phase).toBe('closed');
    expect(failed.change).toEqual({ type: 'keep' });
  });
  it('retains the selected image when the crop dialog closes', () => {
    const selecting = transitionProjectImage(initialProjectImageState, { type: 'select' });
    const selected = transitionProjectImage(selecting, {
      type: 'selected',
      id: selecting.selection,
      file,
    });
    const closed = transitionProjectImage(selected, { type: 'close-crop' });
    expect(closed.change).toEqual({ type: 'replace', file, archive: true });
    expect(closed.crop.phase).toBe('closed');
  });

  it('keeps the saved cover in the album when a new photo is picked and cropped', () => {
    const selecting = transitionProjectImage(initialProjectImageState, { type: 'select' });
    const selected = transitionProjectImage(selecting, {
      type: 'selected',
      id: selecting.selection,
      file,
    });
    const cropped = transitionProjectImage(selected, { type: 'apply', file });
    expect(cropped.change).toEqual({ type: 'replace', file, archive: true });
  });
  it('does not archive when only the saved cover is re-cropped', () => {
    const loading = transitionProjectImage(initialProjectImageState, { type: 'load-crop' });
    const loaded = transitionProjectImage(loading, {
      type: 'loaded-crop',
      id: loading.revision,
      file,
    });
    const cropped = transitionProjectImage(loaded, { type: 'apply', file });
    expect(cropped.change).toEqual({ type: 'replace', file, archive: false });
  });
  it('keeps a delete choice when a new photo is picked after removing', () => {
    const removed = transitionProjectImage(initialProjectImageState, {
      type: 'remove',
      archive: false,
    });
    const selecting = transitionProjectImage(removed, { type: 'select' });
    const selected = transitionProjectImage(selecting, {
      type: 'selected',
      id: selecting.selection,
      file,
    });
    expect(selected.change).toEqual({ type: 'replace', file, archive: false });
  });
  it('round-trips the archive choice through form fields', () => {
    for (const change of [
      { type: 'replace', file, archive: true },
      { type: 'replace', file, archive: false },
      { type: 'remove', archive: true },
      { type: 'remove', archive: false },
      { type: 'keep' },
    ] as const) {
      expect(imageChangeFromFields(imageChangeFields(change))).toEqual(change);
    }
  });
});
