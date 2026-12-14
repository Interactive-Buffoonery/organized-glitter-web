import { expect, it } from 'vitest';
import { clipboardPhotos } from './clipboardPhotos';

const first = new File(['one'], 'one.png', { type: 'image/png' });
const second = new File(['two'], 'two.jpeg', { type: 'image/jpeg' });

it('keeps all pasted photos in order for batch review and only the first for a single picker', () => {
  const files = [first, second];
  expect(clipboardPhotos(files, 'image/*', true).map(file => file.name)).toStrictEqual([
    'one.png',
    'two.jpeg',
  ]);
  expect(clipboardPhotos(files, 'image/*', false).map(file => file.name)).toStrictEqual([
    'one.png',
  ]);
});

it('rejects the whole paste if one image is outside the picker filter', () => {
  expect(() => clipboardPhotos([first, second], 'image/png, image/webp', true)).toThrow(
    'Unsupported image format'
  );
});
