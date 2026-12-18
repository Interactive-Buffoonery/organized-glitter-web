import { isSupportedImageMime } from './imagePolicy';

export function clipboardPhotos(files: File[], accept: string, multiple: boolean) {
  const images = files.filter(file => file.type.startsWith('image/'));
  const selected = multiple ? images : images.slice(0, 1);
  const types = accept.split(',').map(type => type.trim());
  if (
    selected.some(
      file =>
        !isSupportedImageMime(file.type) ||
        (!types.includes('image/*') && !types.includes(file.type))
    )
  ) {
    throw new Error('Unsupported image format');
  }
  return selected;
}

export async function readClipboardPhotos(multiple: boolean) {
  const items = await navigator.clipboard.read();
  const photos: File[] = [];
  for (const item of items) {
    const type =
      item.types.find(isSupportedImageMime) ?? item.types.find(type => type.startsWith('image/'));
    if (!type) continue;
    const blob = await item.getType(type);
    photos.push(new File([blob], `clipboard-${photos.length + 1}.${type.slice(6)}`, { type }));
    if (!multiple) break;
  }
  return photos;
}
