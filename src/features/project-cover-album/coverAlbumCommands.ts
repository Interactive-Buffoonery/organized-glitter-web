export const ALBUM_LIMIT = 20;

export type CoverAlbumCommand =
  | { type: 'replace-cover'; file: File }
  | { type: 'set-cover'; filename: string }
  | { type: 'delete-photo'; filename: string }
  | { type: 'add-photo'; file: File }
  | { type: 'remove-cover'; keepInAlbum: boolean };

export interface CoverAlbumState {
  image: string;
  album: string[];
}

export type FetchProjectFile = (filename: string) => Promise<File>;
export type CoverAlbumUpdate = Record<string, File | File[] | string | string[]>;

/** Appends one photo to the album, dropping the oldest photos to stay within the limit. */
function appendToAlbum(album: string[], file: File, removing: string[] = []): CoverAlbumUpdate {
  const kept = album.filter(name => !removing.includes(name));
  const dropped = [...removing, ...kept.slice(0, Math.max(0, kept.length - ALBUM_LIMIT + 1))];
  return { 'album+': [file], ...(dropped.length ? { 'album-': dropped } : {}) };
}

/** Copies the current cover into the album, dropping the oldest photo when full. */
export async function buildArchiveCurrentCover(
  current: CoverAlbumState,
  fetchFile: FetchProjectFile,
  removing: string[] = []
): Promise<CoverAlbumUpdate> {
  if (!current.image) return removing.length ? { 'album-': removing } : {};
  return appendToAlbum(current.album, await fetchFile(current.image), removing);
}

export async function buildCoverAlbumUpdate(
  command: CoverAlbumCommand,
  current: CoverAlbumState,
  fetchFile: FetchProjectFile
): Promise<CoverAlbumUpdate> {
  switch (command.type) {
    case 'replace-cover':
      return { image: command.file, ...(await buildArchiveCurrentCover(current, fetchFile)) };
    case 'set-cover': {
      if (!current.album.includes(command.filename)) {
        throw new Error('That photo is no longer in the album.');
      }
      return {
        image: await fetchFile(command.filename),
        ...(await buildArchiveCurrentCover(current, fetchFile, [command.filename])),
      };
    }
    case 'delete-photo':
      return { 'album-': [command.filename] };
    case 'add-photo':
      return appendToAlbum(current.album, command.file);
    case 'remove-cover':
      return {
        image: '',
        ...(command.keepInAlbum ? await buildArchiveCurrentCover(current, fetchFile) : {}),
      };
  }
}
