import { parseDate } from '@internationalized/date';
import { sha256Bytes } from '@/features/import-export/archive/v3/canonical';
import { normalizeImageFile, isSupportedImageMime } from '@/utils/image/imagePolicy';

export type Journal = { kind: 'kit' | 'page'; parentId: string };
export const batchLimit = 20;
export const sourceMiB = 25;
export const batchMiB = 40;
const longestEdge = 3072;
const maxBytes = 4 * 1024 ** 2;

export function captureDay(timestamp: unknown): string | undefined {
  if (typeof timestamp !== 'string') return;
  const match = /^(\d{4}):(\d{2}):(\d{2}) ([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.exec(timestamp);
  if (!match) return;
  try {
    // Camera-local day, including when the offset would put UTC on another day.
    return parseDate(match.slice(1, 4).join('-')).toString();
  } catch {
    return;
  }
}

export async function photoNoteId(kind: Journal['kind'], parentId: string, file: File) {
  const hash = sha256Bytes(new Uint8Array(await file.arrayBuffer()));
  return sha256Bytes(
    new TextEncoder().encode(`progress-photo\0${kind}\0${parentId}\0${hash}`)
  ).slice(0, 15);
}

export function selectUpload(file: File, blob: Blob | null) {
  if (
    file.size <= maxBytes &&
    ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
    (!blob?.size || blob.type !== 'image/jpeg' || file.size <= blob.size)
  )
    return file;
  if (blob?.size && blob.type === 'image/jpeg' && blob.size <= maxBytes && blob.size <= file.size)
    return new File([blob], 'progress.jpg', { type: blob.type });
}

async function optimize(file: File) {
  const url = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height || width * height > 50_000_000) throw new Error('Invalid dimensions');
    const scale = Math.min(1, longestEdge / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    // Keep only small previews decoded while reviewing a whole batch.
    const thumb = document.createElement('canvas');
    const ratio = Math.min(1, 240 / Math.max(canvas.width, canvas.height));
    thumb.width = Math.max(1, Math.round(canvas.width * ratio));
    thumb.height = Math.max(1, Math.round(canvas.height * ratio));
    const previewContext = thumb.getContext('2d');
    if (!previewContext) throw new Error('Preview unavailable');
    previewContext.drawImage(canvas, 0, 0, thumb.width, thumb.height);
    const preview = thumb.toDataURL('image/jpeg');
    for (const quality of [0.9, 0.86]) {
      const blob = await new Promise<Blob | null>(resolve =>
        canvas.toBlob(resolve, 'image/jpeg', quality)
      );
      const upload = selectUpload(file, blob);
      if (upload) return { image: upload, preview };
    }
    throw new Error('Could not fit photo');
  } finally {
    canvas.width = canvas.height = 0;
    URL.revokeObjectURL(url);
  }
}

export type Photo = {
  id: string;
  name: string;
  image: File;
  preview: string;
  date: string;
  uncertain: boolean;
  unchanged: boolean;
  caption: string;
  status: 'ready' | 'failed' | 'unconfirmed' | 'saved';
};

export async function preparePhotos(
  journal: Journal,
  files: File[],
  existing: Set<string>,
  today: string,
  signal: AbortSignal,
  progress: (count: number) => void,
  fallbackDay?: (file: File) => string | null
) {
  const photos: Photo[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  for (const [index, source] of files.entries()) {
    if (signal.aborted) break;
    progress(index + 1);
    const file = normalizeImageFile(source);
    if (
      !isSupportedImageMime(file.type) ||
      file.type === 'image/gif' ||
      file.size > sourceMiB * 1024 ** 2
    ) {
      skipped.push(`${source.name}: Choose a still photo up to ${sourceMiB} MiB.`);
      continue;
    }
    try {
      const id = await photoNoteId(journal.kind, journal.parentId, file);
      if (existing.has(id) || seen.has(id)) {
        skipped.push(`${source.name}: ${existing.has(id) ? 'already imported' : 'duplicate'}`);
        continue;
      }
      const { parse } = await import('exifr');
      const tags = await parse(file, { pick: ['DateTimeOriginal'], reviveValues: false }).catch(
        () => undefined
      );
      const day = captureDay(tags?.DateTimeOriginal) ?? fallbackDay?.(source);
      if (signal.aborted) break;
      const { image, preview } = await optimize(file);
      photos.push({
        id,
        name: source.name,
        unchanged: image === file,
        preview,
        image:
          image === file
            ? new File([file], `progress.${file.type.split('/')[1]}`, { type: file.type })
            : image,
        date: day ?? today,
        uncertain: !day || day > today,
        caption: '',
        status: 'ready',
      });
      seen.add(id);
    } catch {
      const reason =
        file.type === 'image/heic' || file.type === 'image/heif'
          ? 'Could not convert this photo to JPEG within the size limits. Choose a JPEG export.'
          : 'Could not prepare this photo. Try a smaller JPEG.';
      skipped.push(`${source.name}: ${reason}`);
    }
  }
  return { photos, skipped };
}
