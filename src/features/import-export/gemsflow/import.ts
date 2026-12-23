import { GemsFlowBusyError, type GemsFlowService } from '@/services/pocketbase/gemsFlow.service';
import type { GemsFlowImportPlan } from './match';
import { openGemsFlowPhotos, type GemsFlowPhotos } from './photos';
import type { GemsFlowPhoto } from './reader';

/** The server doesn't use these ids, and they are most of a color row's size. */
const withoutIds = <T extends object>({
  itemId: _itemId,
  kitItemId: _kitItemId,
  sourceId: _sourceId,
  ...row
}: T & { itemId?: string; kitItemId?: string; sourceId?: string }) => row;

async function uploadPhotos(
  service: GemsFlowService,
  archive: GemsFlowPhotos,
  batch: string,
  source: string,
  photos: GemsFlowPhoto[]
) {
  let uploaded = 0;
  for (const photo of photos) {
    service.checkAccount();
    const { itemId, kind, title, date } = photo;
    try {
      const outcome = await service.upload(
        { source, batch, digest: archive.sha256, photo: { itemId, kind, title, date } },
        await archive.read(photo)
      );
      if (outcome === 'kept' || outcome === 'absent') break;
      if (outcome === 'uploaded') uploaded++;
    } catch (error) {
      // The receipt retains this photo for another attempt.
      service.checkAccount();
      if (error instanceof GemsFlowBusyError) return { uploaded, busy: true };
    }
  }
  return { uploaded, busy: false };
}

async function pendingPhotos(service: GemsFlowService, batch: string) {
  const receipts = await service.history(batch);
  return receipts.reduce((total, receipt) => total + JSON.parse(receipt.pending).length, 0);
}

export async function importGemsFlow(
  service: GemsFlowService,
  plan: GemsFlowImportPlan,
  file: Blob,
  onProgress?: (completed: number, total: number) => void
) {
  const archive = await openGemsFlowPhotos(file);
  const batch = crypto.randomUUID().replaceAll('-', '');
  const counts = {
    batch,
    created: 0,
    stock: 0,
    colors: 0,
    listFailed: 0,
    filled: 0,
    already_imported: 0,
    failed: 0,
    uploaded: 0,
    pending: 0,
    notImported: 0,
    busy: false,
  };
  let checkPending = false;
  const items = [
    ...plan.create.map(kit => ({ kit, libraryId: undefined, patch: kit })),
    ...plan.fill,
  ];
  const lists = plan.lists ?? [];
  const total = items.length + lists.length;
  let completed = 0;
  for (const { kit, libraryId, patch } of items) {
    service.checkAccount();
    const source = kit.itemId;
    const { photos = [], timeEntries, kitColors } = plan.related.get(source) ?? {};
    try {
      const outcome = await service.apply({
        source,
        batch,
        digest: archive.sha256,
        project: libraryId,
        fields: withoutIds(patch),
        timeEntries: timeEntries?.map(withoutIds),
        kitColors: kitColors?.map(withoutIds),
        pending: photos.map(p => p.itemId),
      });
      counts[outcome]++;
      if (outcome !== 'already_imported') {
        const result = await uploadPhotos(service, archive, batch, source, photos);
        counts.busy = result.busy;
        counts.uploaded += result.uploaded;
        if (result.uploaded < photos.length) checkPending = true;
      }
    } catch (error) {
      service.checkAccount();
      counts.busy = error instanceof GemsFlowBusyError;
      if (counts.busy) break;
      counts.failed++;
      if (photos.length) checkPending = true;
    }
    completed++;
    onProgress?.(completed, total);
    if (counts.busy) break;
  }
  for (const fields of counts.busy ? [] : lists) {
    service.checkAccount();
    try {
      const outcome = await service.applyList({
        source: fields.itemId,
        fields: withoutIds(fields),
        batch,
        digest: archive.sha256,
      });
      if (outcome === 'already_imported') counts.already_imported++;
      else if ('catalog' in fields) counts.stock++;
      else counts.colors++;
    } catch (error) {
      service.checkAccount();
      counts.busy = error instanceof GemsFlowBusyError;
      if (counts.busy) break;
      counts.listFailed++;
    }
    completed++;
    onProgress?.(completed, total);
  }
  counts.notImported = total - completed;
  if (checkPending) counts.pending = await pendingPhotos(service, batch);
  return counts;
}

export async function retryGemsFlowPhotos(
  service: GemsFlowService,
  batch: string,
  file: Blob,
  photos: readonly GemsFlowPhoto[]
) {
  const receipts = await service.history(batch);
  const counts = { uploaded: 0, pending: 0, busy: false };
  if (!receipts.length) return counts;
  const archive = await openGemsFlowPhotos(file, receipts[0].digest);
  let checkPending = false;
  const byId = new Map(photos.map(photo => [photo.itemId, photo]));
  for (const receipt of receipts) {
    const ids: string[] = JSON.parse(receipt.pending);
    const selected = ids
      .map(id => byId.get(id))
      .filter((p): p is GemsFlowPhoto => p?.kitItemId === receipt.source);
    const { uploaded, busy } = await uploadPhotos(
      service,
      archive,
      batch,
      receipt.source,
      selected
    );
    counts.uploaded += uploaded;
    if (uploaded < ids.length) checkPending = true;
    counts.busy = busy;
    if (busy) break;
  }
  if (checkPending) counts.pending = await pendingPhotos(service, batch);
  return counts;
}

export async function undoGemsFlow(service: GemsFlowService, batch: string) {
  const counts = { removed: 0, restored: 0, kept: 0, absent: 0, failed: 0, busy: false };
  for (const receipt of await service.history(batch)) {
    try {
      counts[await service.undo(receipt)]++;
    } catch (error) {
      service.checkAccount();
      counts.busy = error instanceof GemsFlowBusyError;
      if (counts.busy) break;
      counts.failed++;
    }
  }
  return counts;
}
