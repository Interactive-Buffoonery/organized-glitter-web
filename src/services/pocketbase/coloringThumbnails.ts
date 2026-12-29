// PocketBase returns the original file for sizes missing from the field's thumbnail list.
export const COLORING_THUMBNAIL = '480x600f';
const PHOTO_PREVIEW = '960x1200f';

/** Thumbnail of a stored photo. Blob and other local preview URLs are returned unchanged. */
export const photoThumbnailUrl = (url: string, size = COLORING_THUMBNAIL) =>
  url.includes('/api/files/') ? `${url}${url.includes('?') ? '&' : '?'}thumb=${size}` : url;

/** Large on-page photo. The opened photo loads the original. */
export const photoPreviewUrl = (url: string) => photoThumbnailUrl(url, PHOTO_PREVIEW);

/** Next larger file of a photo sized above, up to the original. Other URLs have none. */
export const largerPhotoUrl = (url: string) =>
  url.endsWith(`thumb=${COLORING_THUMBNAIL}`)
    ? `${url.slice(0, -COLORING_THUMBNAIL.length)}${PHOTO_PREVIEW}`
    : url.endsWith(`thumb=${PHOTO_PREVIEW}`)
      ? url.replace(/[?&]thumb=[^&]*$/, '')
      : undefined;
