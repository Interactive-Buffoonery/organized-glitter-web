// PocketBase returns the original file for sizes missing from the field's thumbnail list.
export const COLORING_THUMBNAIL = '480x600f';

/** Thumbnail of a stored photo. Blob and other local preview URLs are returned unchanged. */
export const photoThumbnailUrl = (url: string) =>
  url.includes('/api/files/')
    ? `${url}${url.includes('?') ? '&' : '?'}thumb=${COLORING_THUMBNAIL}`
    : url;
