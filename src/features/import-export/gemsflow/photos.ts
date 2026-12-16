import { Hash } from 'fast-sha256';
import JSZip from 'jszip';

import { inferImageMimeFromExtension } from '@/utils/image/imagePolicy';

import {
  assertArchiveCentralDirectoryLimits,
  assertArchiveZipMetadataLimits,
  MAX_ARCHIVE_ENTRY_BYTES,
} from '../archive/archiveImportLimits';
import { readBoundedBlob } from '../archive/archiveZipRead';
import { bytesToHex } from '../archive/v3/canonical';
import { GEMSFLOW_MAX_ZIP_BYTES, isSafeEntryPath, type GemsFlowPhoto } from './reader';

export type GemsFlowPhotoErrorCode = 'too_large' | 'wrong_type' | 'changed' | 'missing_photo';

export class GemsFlowPhotoError extends Error {
  constructor(readonly code: GemsFlowPhotoErrorCode) {
    super(`GemsFlow photo read failed: ${code}`);
    this.name = 'GemsFlowPhotoError';
  }
}

export interface GemsFlowPhotos {
  /** Hex SHA-256 of the whole ZIP. Pass it back on a retry to refuse a different file. */
  sha256: string;
  read(photo: GemsFlowPhoto): Promise<File>;
}

const HASH_CHUNK_BYTES = 8 * 1024 * 1024;
async function sha256Blob(file: Blob) {
  const hash = new Hash();
  for (let offset = 0; offset < file.size; offset += HASH_CHUNK_BYTES) {
    hash.update(new Uint8Array(await file.slice(offset, offset + HASH_CHUNK_BYTES).arrayBuffer()));
  }
  return bytesToHex(hash.digest());
}

/**
 * Opens a GemsFlow ZIP for reading photos one at a time. Only the central
 * directory is parsed up front; each read inflates a single bounded entry.
 */
export async function openGemsFlowPhotos(
  file: Blob,
  expectedSha256?: string
): Promise<GemsFlowPhotos> {
  if (file.size > GEMSFLOW_MAX_ZIP_BYTES) throw new GemsFlowPhotoError('too_large');
  const sha256 = await sha256Blob(file);
  if (expectedSha256 !== undefined && sha256 !== expectedSha256.toLowerCase()) {
    throw new GemsFlowPhotoError('changed');
  }

  let zip: JSZip;
  try {
    await assertArchiveCentralDirectoryLimits(file);
    zip = await JSZip.loadAsync(file);
    assertArchiveZipMetadataLimits(zip);
  } catch (error) {
    throw new GemsFlowPhotoError(
      error instanceof Error && /too large|too many|compression ratio/i.test(error.message)
        ? 'too_large'
        : 'wrong_type'
    );
  }

  return {
    sha256,
    async read(photo) {
      const { path } = photo;
      const entry = zip.file(path);
      const mime = inferImageMimeFromExtension(path);
      if (!entry || !isSafeEntryPath(zip, path) || !mime) {
        throw new GemsFlowPhotoError('missing_photo');
      }
      let blob: Blob;
      try {
        blob = await readBoundedBlob(
          entry,
          MAX_ARCHIVE_ENTRY_BYTES,
          { expandedBytes: 0 },
          MAX_ARCHIVE_ENTRY_BYTES
        );
      } catch (error) {
        throw new GemsFlowPhotoError(
          error instanceof Error && /too large/i.test(error.message) ? 'too_large' : 'wrong_type'
        );
      }
      return new File([blob], path.split('/').pop() ?? path, { type: mime });
    },
  };
}
