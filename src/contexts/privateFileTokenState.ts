import { createContext } from 'react';

export type FileToken = {
  userId: string;
  value: string;
  issuedAt: number;
  /** Request one shared refresh when an image fails with this token. */
  refreshOnError?: (failedToken: string) => Promise<string | null>;
};

export const PrivateFileTokenContext = createContext<FileToken | null>(null);

// Reusing the address that last loaded lets the browser use its saved copy after
// the token changes. Memory only: these addresses contain access tokens.
const MAX_LOADED_PHOTOS = 500;
const loadedPhotos = new Map<string, string>();

const photoKey = (userId: string | undefined, fileUrl: string | undefined) =>
  `${userId} ${fileUrl}`;

export function recallLoadedPhoto(userId: string | undefined, fileUrl: string | undefined) {
  return loadedPhotos.get(photoKey(userId, fileUrl));
}

export function rememberLoadedPhoto(userId: string, fileUrl: string, resolvedSrc: string) {
  const key = photoKey(userId, fileUrl);
  loadedPhotos.delete(key);
  loadedPhotos.set(key, resolvedSrc);
  if (loadedPhotos.size > MAX_LOADED_PHOTOS) {
    loadedPhotos.delete(loadedPhotos.keys().next().value!);
  }
}

export function forgetLoadedPhoto(userId: string | undefined, fileUrl: string | undefined) {
  loadedPhotos.delete(photoKey(userId, fileUrl));
}

export function forgetAllLoadedPhotos() {
  loadedPhotos.clear();
}
