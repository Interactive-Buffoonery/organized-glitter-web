// PocketBase returns the original file for sizes missing from the field's thumbnail list.
export const COLORING_THUMBNAIL = '480x600f';

/** Thumbnail of a stored photo. Blob and other local preview URLs are returned unchanged. */
export const photoThumbnailUrl = (url: string, size = COLORING_THUMBNAIL) =>
  url.includes('/api/files/') ? `${url}${url.includes('?') ? '&' : '?'}thumb=${size}` : url;

/** Large on-page photo. The opened photo loads the original. */
export const photoPreviewUrl = (url: string) => photoThumbnailUrl(url, '960x1200f');
