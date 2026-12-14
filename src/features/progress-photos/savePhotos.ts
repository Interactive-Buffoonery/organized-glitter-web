import { ColoringPageProgressNotesService } from '@/services/pocketbase/coloringPageProgressNotes.service';
import { ProgressNotesService } from '@/services/pocketbase/progressNotes.service';
import type { Journal, Photo } from './importPhotos';

async function listJournal({ kind, parentId }: Journal) {
  return kind === 'kit'
    ? ProgressNotesService.listByProject(parentId)
    : ColoringPageProgressNotesService.listByPage(parentId);
}

export async function savePhotos(
  journal: Journal,
  photos: Photo[],
  signal: AbortSignal,
  report: (id: string, status: Photo['status']) => void
) {
  // Refresh before each attempt, including retries after an unknown network outcome.
  const existing = await listJournal(journal);
  for (const photo of photos) {
    if (signal.aborted) break;
    const { id, image, date, caption } = photo;
    const prior = existing.find(note => note.id === id);
    if (prior) {
      report(id, prior.imageUrl ? 'saved' : 'failed');
      continue;
    }
    const data = { archiveId: id, imageFile: image, date, content: caption.trim() };
    try {
      if (journal.kind === 'kit')
        await ProgressNotesService.create({ ...data, project: journal.parentId });
      else await ColoringPageProgressNotesService.create({ ...data, page: journal.parentId });
      report(id, 'saved');
    } catch {
      // A dropped response can mean the multipart create already committed.
      const notes = await listJournal(journal).catch(() => null);
      if (!notes) {
        report(id, 'unconfirmed');
        continue;
      }
      report(id, notes.some(note => note.id === id && note.imageUrl) ? 'saved' : 'failed');
    }
  }
}
