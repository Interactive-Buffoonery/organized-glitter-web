import type { GemsFlowService } from '@/services/pocketbase/gemsFlow.service';
import type { GemsFlowImportPlan } from './match';
import { openGemsFlowPhotos, type GemsFlowPhotos } from './photos';
import type { GemsFlowPhoto } from './reader';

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
    try {
      const outcome = await service.upload(
        { source, batch, digest: archive.sha256, photo },
        await archive.read(photo)
      );
      if (outcome === 'kept' || outcome === 'absent') break;
      if (outcome === 'uploaded') uploaded++;
    } catch {
      // The receipt retains this photo for another attempt.
      service.checkAccount();
    }
  }
  return uploaded;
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
        fields: patch,
        timeEntries,
        kitColors,
        pending: photos.map(p => p.itemId),
      });
      counts[outcome]++;
      if (outcome !== 'already_imported') {
        const uploaded = await uploadPhotos(service, archive, batch, source, photos);
        counts.uploaded += uploaded;
        if (uploaded < photos.length) checkPending = true;
      }
    } catch {
      service.checkAccount();
      counts.failed++;
      if (photos.length) checkPending = true;
    }
    onProgress?.(++completed, total);
  }
  for (const fields of lists) {
    service.checkAccount();
    try {
      const outcome = await service.applyList({
        source: fields.itemId,
        fields,
        batch,
        digest: archive.sha256,
      });
      if (outcome === 'already_imported') counts.already_imported++;
      else if ('catalog' in fields) counts.stock++;
      else counts.colors++;
    } catch {
      service.checkAccount();
      counts.listFailed++;
    }
    onProgress?.(++completed, total);
  }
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
  const counts = { uploaded: 0, pending: 0 };
  if (!receipts.length) return counts;
  const archive = await openGemsFlowPhotos(file, receipts[0].digest);
  let checkPending = false;
  const byId = new Map(photos.map(photo => [photo.itemId, photo]));
  for (const receipt of receipts) {
    const ids: string[] = JSON.parse(receipt.pending);
    const selected = ids
      .map(id => byId.get(id))
      .filter((p): p is GemsFlowPhoto => p?.kitItemId === receipt.source);
    const uploaded = await uploadPhotos(service, archive, batch, receipt.source, selected);
    counts.uploaded += uploaded;
    if (uploaded < ids.length) checkPending = true;
  }
  if (checkPending) counts.pending = await pendingPhotos(service, batch);
  return counts;
}

export async function undoGemsFlow(service: GemsFlowService, batch: string) {
  const counts = { removed: 0, restored: 0, kept: 0, absent: 0, failed: 0 };
  for (const receipt of await service.history(batch)) {
    try {
      counts[await service.undo(receipt)]++;
    } catch {
      service.checkAccount();
      counts.failed++;
    }
  }
  return counts;
}
