import { ErrorHandler } from '@/services/pocketbase/base/ErrorHandler';
import { preparePhotoFileForUpload } from '@/utils/image/preparePhotoFileForUpload';
import { normalizeDateOnlyValue } from '@/utils/date/timezoneUtils';
import type { ArchiveProgressNote, ArchiveImportResult, ProgressNoteRestoreRef } from './types';
import { sha256Bytes } from './v3/canonical';

export interface SavedProgressNote {
  id: string;
  content: string;
  date: string;
  loadImage?: () => Promise<Blob>;
}

type NoteFields = { content: string; date: string; archiveId?: string };
export type CreateProgressNote = (
  parentId: string,
  note: NoteFields,
  imageFile?: File
) => Promise<{ id: string } | void>;

function noteKeyFor(note: NoteFields, hasImage: boolean): string {
  return JSON.stringify([normalizeDateOnlyValue(note.date), note.content.trim(), hasImage]);
}

async function digest(file: Blob): Promise<string> {
  return sha256Bytes(new Uint8Array(await file.arrayBuffer()));
}

function mayHaveSaved(error: unknown): boolean {
  if (!ErrorHandler.isPocketBaseError(error)) return false;
  return (
    error.type === 'network' ||
    (error.type === 'server' && (error.status ?? 0) >= 500) ||
    (error.type === 'validation' && Boolean(error.fieldErrors?.id))
  );
}

export async function restoreProgressNotes({
  notes,
  listExisting,
  restoreId,
  hasPhoto,
  loadOriginal,
  create,
  result,
}: {
  notes: ArchiveProgressNote[];
  listExisting: () => Promise<SavedProgressNote[]>;
  restoreId?: (ref: ProgressNoteRestoreRef) => Promise<string>;
  hasPhoto: (path: string) => boolean;
  loadOriginal: (path: string) => Promise<File | undefined>;
  create: (note: NoteFields, image?: File) => Promise<{ id: string } | void>;
  result: ArchiveImportResult;
}): Promise<void> {
  const existing = await listExisting();
  const available = new Map(existing.map(note => [note.id, note]));
  function take(id?: string) {
    if (!id) return;
    const saved = available.get(id);
    available.delete(id);
    return saved;
  }

  const planned = [];
  for (const note of notes) {
    let archiveId = await restoreId?.(note.ref);
    const restored = take(archiveId);
    const withPhoto = Boolean(note.imagePath && hasPhoto(note.imagePath));

    // A missing file leaves the full ID free. Older restores sometimes used
    // that ID for just the caption. Either half can be edited or deleted.
    if (note.imagePath && (existing.length > 0 || !withPhoto)) {
      const captionId = await restoreId?.(`caption:${note.ref}`);
      const caption = take(captionId);
      const photoId = await restoreId?.(`photo:${note.ref}`);
      const photo = take(photoId);
      if (withPhoto) {
        if (restored?.loadImage || photo?.loadImage) {
          result.skippedRecordCount++;
          continue;
        }
        if (restored) archiveId = photo ? undefined : photoId;
      } else {
        if (restored || caption || photo || !note.content.trim()) {
          result.skippedRecordCount++;
          continue;
        }
        archiveId = captionId;
      }
    } else if (restored) {
      result.skippedRecordCount++;
      continue;
    }

    planned.push({ note, archiveId, noteKey: noteKeyFor(note, withPhoto) });
  }

  // Reserve source IDs before a different entry can claim them by content.
  const pending = planned.filter(({ note, noteKey }) => {
    const original = available.get(note.oldId);
    if (!original || noteKeyFor(original, Boolean(original.loadImage)) !== noteKey) return true;
    available.delete(original.id);
    result.skippedRecordCount++;
    return false;
  });

  const needed = new Set(pending.map(entry => entry.noteKey));
  const matches = new Map<string, Map<string, number>>();
  for (const saved of available.values()) {
    const noteKey = noteKeyFor(saved, Boolean(saved.loadImage));
    if (!needed.has(noteKey)) continue;
    const counts = matches.get(noteKey) ?? new Map<string, number>();
    const hash = saved.loadImage ? await digest(await saved.loadImage()) : '';
    counts.set(hash, (counts.get(hash) ?? 0) + 1);
    matches.set(noteKey, counts);
  }

  // Each saved note covers one archive entry. New writes never count as prior matches.
  for (const { note, archiveId, noteKey } of pending) {
    const counts = matches.get(noteKey);
    const original = note.imagePath ? await loadOriginal(note.imagePath) : undefined;
    let image: File | undefined;
    if (counts?.size) {
      let hash = original ? await digest(original) : '';
      // Earlier web restores compressed uploads and assigned fresh record IDs.
      if (original && !counts.has(hash)) {
        image = await preparePhotoFileForUpload(original);
        hash = await digest(image);
      }
      const count = counts.get(hash);
      if (count) {
        if (count === 1) counts.delete(hash);
        else counts.set(hash, count - 1);
        result.skippedRecordCount++;
        continue;
      }
    }
    if (original) image ??= await preparePhotoFileForUpload(original);
    let saved;
    try {
      saved = await create({ content: note.content, date: note.date, archiveId }, image);
    } catch (error) {
      // A lost response can trigger a browser retry before this import finishes.
      // Confirm the write in the same journal without sending another create.
      if (!archiveId || !mayHaveSaved(error)) throw error;
      saved = (await listExisting()).find(row => row.id === archiveId);
      if (!saved || noteKeyFor(saved, Boolean(saved.loadImage)) !== noteKey) throw error;
      if (image && saved.loadImage) {
        const hash = await digest(await saved.loadImage());
        if (hash !== (await digest(image)) && (!original || hash !== (await digest(original)))) {
          throw error;
        }
      }
    }
    if (saved?.id) result.refMap[note.ref] = saved.id;
    result.createdProgressNoteCount++;
    if (image) result.importedPhotoCount++;
  }
}
