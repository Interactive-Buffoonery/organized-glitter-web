import { memberKey } from '@/features/collections/libraryCollectionModel';
import type { CollectionMember, CraftCollection } from '@/features/collections/types';
import { ArchiveCollectionsService } from '@/services/pocketbase/archiveCollections.service';
import type {
  ArchiveImportRecoveryStore,
  CollectionRecoveryCheckpoint,
} from './archiveImportRecovery';
import type {
  ArchiveCollection,
  ArchiveCollectionMemberRef,
  ArchiveImportResult,
  OrganizedGlitterArchiveManifestV1,
} from './types';

type CollectionMetadata = Pick<CraftCollection, 'name' | 'description' | 'start_day' | 'end_day'>;

export interface CollectionMembershipReview {
  archived: CollectionMetadata & { restore_key: string };
  saved: CollectionMetadata;
  additions: Array<{
    ref: ArchiveCollectionMemberRef;
    kind: CollectionMember['kind'];
    label: string;
    thumbnail?: () => Promise<Blob | undefined>;
  }>;
  keptMembershipCount: number;
  unavailableMembershipCount: number;
}

export type ConfirmCollectionMemberships = (
  review: CollectionMembershipReview
) => Promise<readonly ArchiveCollectionMemberRef[]>;

export interface RestoreArchiveCollectionsOptions {
  resolveRules?: (
    collection: ArchiveCollection
  ) => Promise<Pick<CraftCollection, 'auto_project_tag' | 'auto_page_tag'>>;
  userId: string;
  assertSession: () => void;
  confirm?: ConfirmCollectionMemberships;
  loadThumbnail?: (path: string) => Promise<Blob | undefined>;
}

export function emptyCollectionImportCounts(): NonNullable<ArchiveImportResult['collections']> {
  return {
    created: 0,
    skipped: 0,
    incomplete: 0,
    addedMemberships: 0,
    skippedMemberships: 0,
    unavailableMemberships: 0,
    failedMemberships: 0,
    summaries: [],
  };
}

function approvalKey(ref: ArchiveCollectionMemberRef, destination: string) {
  return JSON.stringify([ref, destination]);
}

export function collectionDecisions(
  checkpoint: CollectionRecoveryCheckpoint | undefined,
  parentId: string
) {
  const pending =
    checkpoint?.collectionId === parentId && !checkpoint.completed ? checkpoint : undefined;
  const resumeNew = pending && pending.approvedMembers === undefined;
  const approved = new Set(pending?.approvedMembers);
  const skipped = new Set(pending?.skippedRefs);
  return {
    approved,
    skipped,
    action(ref: ArchiveCollectionMemberRef, destination: string) {
      if (skipped.has(ref)) return 'skip';
      // Older checkpoints recorded only the destination after an all-items approval.
      return resumeNew || approved.has(approvalKey(ref, destination)) || approved.has(destination)
        ? 'add'
        : 'review';
    },
  };
}

function reviewMetadata({ name, description, start_day, end_day }: CollectionMetadata) {
  return { name, description, start_day, end_day };
}

export async function restoreArchiveCollections(
  manifest: OrganizedGlitterArchiveManifestV1,
  result: ArchiveImportResult,
  confirmed: ReadonlySet<ArchiveCollectionMemberRef>,
  recovery: ArchiveImportRecoveryStore,
  { userId, assertSession, confirm, loadThumbnail, resolveRules }: RestoreArchiveCollectionsOptions
) {
  const counts = (result.collections = emptyCollectionImportCounts());
  const labels = new Map<ArchiveCollectionMemberRef, string>();
  const photos = new Map<ArchiveCollectionMemberRef, string>();
  for (const project of manifest.diamondProjects) {
    labels.set(project.ref, project.title);
    const photo = project.coverPhotoPath ?? project.albumPhotoPaths?.[0];
    if (photo) photos.set(project.ref, photo);
  }
  for (const book of manifest.coloringBooks) {
    for (const page of book.pages) {
      labels.set(page.ref, `${book.title}, page ${page.pageNumber}`);
      const photo = page.photoPaths[0] ?? book.coverPhotoPath;
      if (photo) photos.set(page.ref, photo);
    }
  }
  const destinationCounts = new Map<string, number>();
  for (const ref of labels.keys()) {
    const id = result.refMap[ref];
    if (!id) continue;
    const key = ref.startsWith('project:') ? `project:${id}` : `page:${id}`;
    destinationCounts.set(key, (destinationCounts.get(key) ?? 0) + 1);
  }

  const collections = manifest.collections ?? [];
  for (const [index, collection] of collections.entries()) {
    try {
      assertSession();
      await restoreCollection(collection);
    } catch {
      try {
        assertSession();
      } catch (error) {
        counts.incomplete += collections.length - index;
        throw error;
      }
      counts.incomplete += 1;
      result.errors.push(
        `${collection.name}: collection restore could not finish. Retry the same backup.`
      );
    }
  }

  async function restoreCollection(collection: ArchiveCollection) {
    const key = collection.restore_key;
    const checkpoint = recovery.getCollection(key);
    let parent = await ArchiveCollectionsService.findByRestoreKey(userId, key);
    let createdHere = false;
    assertSession();
    if (checkpoint?.completed && (!parent || parent.id === checkpoint.collectionId)) {
      counts.skipped += 1;
      return;
    }

    const candidates: Array<{ member: CollectionMember; ref: ArchiveCollectionMemberRef }> = [];
    for (const ref of collection.memberRefs) {
      const id = result.refMap[ref];
      if (!confirmed.has(ref) || !id) continue;
      const member: CollectionMember = {
        kind: ref.startsWith('project:') ? 'project' : 'page',
        id,
      };
      if (destinationCounts.get(memberKey(member)) === 1) candidates.push({ member, ref });
    }

    if (!parent && checkpoint?.collectionId) {
      counts.incomplete += 1;
      counts.unavailableMemberships += collection.memberRefs.length;
      result.errors.push(
        `${collection.name}: the previously restored collection is no longer available.`
      );
      return;
    }

    if (!parent) {
      recovery.saveCollection(key, { collectionId: '', completed: false });
      try {
        const hasRules = collection.autoProjectTag || collection.autoPageTag;
        if (hasRules && !resolveRules) throw new Error('Collection rule restore is unavailable.');
        const rules = hasRules ? await resolveRules!(collection) : {};
        assertSession();
        parent = await ArchiveCollectionsService.create(userId, collection, rules);
        createdHere = true;
        counts.created += 1;
      } catch (error) {
        assertSession();
        // The stable key resolves a lost create response or a concurrent create.
        parent = await ArchiveCollectionsService.findByRestoreKey(userId, key);
        if (!parent) throw error;
      }
      assertSession();
      recovery.saveCollection(key, {
        collectionId: parent.id,
        completed: false,
        approvedMembers: createdHere ? undefined : [],
      });
    }

    const parentId = parent.id;
    const { approved, skipped, action } = collectionDecisions(
      recovery.getCollection(key),
      parentId
    );
    const savedMembers = await ArchiveCollectionsService.listMembers(userId, parentId);
    assertSession();
    const savedMemberKeys = new Set(savedMembers.map(memberKey));
    const matched = new Set(candidates.map(({ ref }) => ref));
    const labelFor = (ref: ArchiveCollectionMemberRef) => labels.get(ref) || 'Unnamed library item';
    const unavailable = collection.memberRefs
      .filter(ref => !matched.has(ref) && !skipped.has(ref))
      .map(labelFor);
    const summary = {
      key,
      name: parent.name,
      created: createdHere,
      added: 0,
      skipped: 0,
      unavailable,
      failed: [] as string[],
    };
    counts.summaries.push(summary);
    counts.unavailableMemberships += unavailable.length;
    const missing = candidates.filter(({ member }) => !savedMemberKeys.has(memberKey(member)));
    const forReview = missing.filter(
      ({ member, ref }) => action(ref, memberKey(member)) === 'review'
    );
    if (forReview.length > 0) {
      if (!confirm) throw new Error('Review required for missing items.');
      const selected = new Set(
        await confirm({
          archived: { ...reviewMetadata(collection), restore_key: key },
          saved: reviewMetadata(parent),
          additions: forReview.map(({ member, ref }) => {
            const path = photos.get(ref);
            return {
              ref,
              kind: member.kind,
              label: labelFor(ref),
              thumbnail: path && loadThumbnail ? () => loadThumbnail(path) : undefined,
            };
          }),
          keptMembershipCount: savedMembers.length,
          unavailableMembershipCount: unavailable.length,
        })
      );
      assertSession();
      for (const { ref } of forReview) {
        if (!selected.has(ref)) skipped.add(ref);
      }
      const saveDecisions = () =>
        recovery.saveCollection(key, {
          collectionId: parentId,
          completed: false,
          approvedMembers: [...approved],
          skippedRefs: [...skipped],
        });
      saveDecisions();
      if (selected.size) {
        const latest = await ArchiveCollectionsService.findByRestoreKey(userId, key);
        assertSession();
        if (latest?.id !== parentId || latest.updated !== parent.updated) {
          approved.clear();
          saveDecisions();
          throw new Error('The collection changed during review.');
        }
        for (const { member, ref } of forReview) {
          if (selected.has(ref)) approved.add(approvalKey(ref, memberKey(member)));
        }
        saveDecisions();
      }
    }
    summary.skipped = skipped.size;
    counts.skippedMemberships += summary.skipped;
    for (const { member, ref } of missing) {
      if (action(ref, memberKey(member)) !== 'add') continue;
      assertSession();
      try {
        if (await ArchiveCollectionsService.ensureMember(userId, parentId, member, assertSession)) {
          counts.addedMemberships += 1;
          summary.added += 1;
        }
      } catch {
        assertSession();
        summary.failed.push(labelFor(ref));
        counts.failedMemberships += 1;
      }
    }
    if (unavailable.length || summary.failed.length) {
      counts.incomplete += 1;
      return;
    }
    recovery.saveCollection(key, {
      collectionId: parentId,
      completed: true,
      skippedRefs: [...skipped],
    });
    if (missing.length === 0 && !createdHere) counts.skipped += 1;
  }
}
