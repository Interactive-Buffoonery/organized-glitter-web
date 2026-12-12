export const ALBUM_LIMIT = 20;

export class AlbumFullError extends Error {
  readonly type = 'validation';
  readonly retryable = false;

  constructor() {
    super('This album is full. Remove a photo from the album before adding another.');
    this.name = 'AlbumFullError';
  }
}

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

function assertAlbumSpace(album: string[], removing: string[] = []): void {
  const kept = album.filter(name => !removing.includes(name));
  if (kept.length >= ALBUM_LIMIT) throw new AlbumFullError();
}

/** Copies the current cover into the album without deleting any saved photos. */
export async function buildArchiveCurrentCover(
  current: CoverAlbumState,
  fetchFile: FetchProjectFile,
  removing: string[] = []
): Promise<CoverAlbumUpdate> {
  if (!current.image) return removing.length ? { 'album-': removing } : {};
  assertAlbumSpace(current.album, removing);
  return {
    'album+': [await fetchFile(current.image)],
    ...(removing.length ? { 'album-': removing } : {}),
  };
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
      assertAlbumSpace(current.album);
      return { 'album+': [command.file] };
    case 'remove-cover':
      return {
        image: '',
        ...(command.keepInAlbum ? await buildArchiveCurrentCover(current, fetchFile) : {}),
      };
  }
}
