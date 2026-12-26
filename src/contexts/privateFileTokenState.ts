import { createContext } from 'react';

export type FileToken = {
  userId: string;
  value: string;
  issuedAt: number;
  /** Request one shared refresh when an image fails with this token. */
  refreshOnError?: (failedToken: string) => Promise<string | null>;
};

export const PrivateFileTokenContext = createContext<FileToken | null>(null);

export type LoadedPhoto = {
  fileUrl: string;
  userId: string | undefined;
  resolvedSrc: string;
  shownUrl: string;
  width: number;
  height: number;
};

const MAX_LOADED_PHOTOS = 500;

/**
 * Photos already shown this session, by address without the token. Reusing the address that
 * loaded lets the browser use its saved copy after the token changes.
 * Memory only: these addresses contain access tokens.
 */
export const loadedPhotos = new Map<string, LoadedPhoto>();

export function rememberLoadedPhoto(photo: LoadedPhoto) {
  loadedPhotos.delete(photo.fileUrl);
  loadedPhotos.set(photo.fileUrl, photo);
  if (loadedPhotos.size > MAX_LOADED_PHOTOS) {
    loadedPhotos.delete(loadedPhotos.keys().next().value!);
  }
}
