import type { CollectionMember, CraftCollection } from '@/features/collections/types';
import { ArchiveCollectionsService } from '@/services/pocketbase/archiveCollections.service';
import type { ArchiveImportRecoveryStore } from './archiveImportRecovery';
import type {
  ArchiveCollection,
  ArchiveCollectionMemberRef,
  ArchiveImportResult,
  OrganizedGlitterArchiveManifestV1,
} from './types';

type CollectionMetadata = Pick<CraftCollection, 'name' | 'description' | 'start_day' | 'end_day'>;

export interface CollectionMembershipReview {
  archived: CollectionMetadata;
  saved: CollectionMetadata;
  additions: Array<{ kind: CollectionMember['kind']; label: string }>;
  keptMembershipCount: number;
  unavailableMembershipCount: number;
}

export type ConfirmCollectionMemberships = (review: CollectionMembershipReview) => Promise<boolean>;

export interface RestoreArchiveCollectionsOptions {
  userId: string;
  assertSession: () => void;
  confirm?: ConfirmCollectionMemberships;
}

export function emptyCollectionImportCounts(): NonNullable<ArchiveImportResult['collections']> {
  return { created: 0, skipped: 0, incomplete: 0, addedMemberships: 0, skippedMemberships: 0 };
}

function memberKey(member: CollectionMember) {
  return `${member.kind}:${member.id}`;
}

function reviewMetadata({ name, description, start_day, end_day }: CollectionMetadata) {
  return { name, description, start_day, end_day };
}

export async function restoreArchiveCollections(
  manifest: OrganizedGlitterArchiveManifestV1,
  result: ArchiveImportResult,
  confirmed: ReadonlySet<ArchiveCollectionMemberRef>,
  recovery: ArchiveImportRecoveryStore,
  { userId, assertSession, confirm }: RestoreArchiveCollectionsOptions
) {
  const counts = (result.collections = emptyCollectionImportCounts());
  const labels = new Map<ArchiveCollectionMemberRef, string>();
  for (const project of manifest.diamondProjects) labels.set(project.ref, project.title);
  for (const book of manifest.coloringBooks) {
    for (const page of book.pages) labels.set(page.ref, `${book.title}, page ${page.pageNumber}`);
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
    const unavailable = collection.memberRefs.length - candidates.length;
    if (!parent && checkpoint?.collectionId) {
      counts.incomplete += 1;
      counts.skippedMemberships += collection.memberRefs.length;
      result.errors.push(
        `${collection.name}: the previously restored collection is no longer available.`
      );
      return;
    }

    if (!parent) {
      recovery.saveCollection(key, { collectionId: '', completed: false });
      try {
        parent = await ArchiveCollectionsService.create(userId, collection);
        createdHere = true;
        counts.created += 1;
      } catch (error) {
        assertSession();
        // The stable key resolves a lost create response or a concurrent create.
        parent = await ArchiveCollectionsService.findByRestoreKey(userId, key);
        if (!parent) throw error;
      }
      assertSession();
      recovery.saveCollection(key, { collectionId: parent.id, completed: false });
    }

    const parentId = parent.id;
    const pending = recovery.getCollection(key);
    const canResume =
      pending && !pending.completed && (!pending.collectionId || pending.collectionId === parentId);
    const resumeNewCollection = canResume && pending.approvedMembers === undefined;
    const approvedMembers = new Set(canResume ? pending.approvedMembers : []);
    const savedMembers = await ArchiveCollectionsService.listMembers(userId, parentId);
    assertSession();
    const savedMemberKeys = new Set(savedMembers.map(memberKey));
    const missing = candidates.filter(({ member }) => !savedMemberKeys.has(memberKey(member)));
    const forReview = resumeNewCollection
      ? []
      : missing.filter(({ member }) => !approvedMembers.has(memberKey(member)));
    let declined = 0;
    if (forReview.length > 0) {
      const approved = await confirm?.({
        archived: reviewMetadata(collection),
        saved: reviewMetadata(parent),
        additions: forReview.map(({ member, ref }) => ({
          kind: member.kind,
          label: labels.get(ref) ?? 'Unnamed library item',
        })),
        keptMembershipCount: savedMembers.length,
        unavailableMembershipCount: unavailable,
      });
      assertSession();
      if (!approved) {
        declined = forReview.length;
        result.warnings.push({
          code: 'collection-memberships-not-approved',
          message: `${collection.name}: ${declined} missing memberships were left for review.`,
        });
      } else {
        const latest = await ArchiveCollectionsService.findByRestoreKey(userId, key);
        assertSession();
        if (latest?.id !== parentId || latest.updated !== parent.updated) {
          throw new Error('The collection changed during review.');
        }
        for (const { member } of forReview) approvedMembers.add(memberKey(member));
      }
    }
    if (approvedMembers.size > 0) {
      recovery.saveCollection(key, {
        collectionId: parentId,
        completed: false,
        approvedMembers: [...approvedMembers],
      });
    }

    let failed = 0;
    for (const { member } of missing) {
      if (!resumeNewCollection && !approvedMembers.has(memberKey(member))) continue;
      assertSession();
      try {
        if (await ArchiveCollectionsService.ensureMember(userId, parentId, member, assertSession)) {
          counts.addedMemberships += 1;
        }
      } catch {
        assertSession();
        failed += 1;
      }
    }
    if (unavailable + failed + declined > 0) {
      counts.incomplete += 1;
      counts.skippedMemberships += unavailable + failed + declined;
      if (unavailable > 0) {
        result.errors.push(
          `${collection.name}: ${unavailable} memberships had no confirmed project or page.`
        );
      }
      if (failed > 0) {
        result.errors.push(
          `${collection.name}: ${failed} memberships could not be saved. Retry the same backup.`
        );
      }
      return;
    }
    recovery.saveCollection(key, { collectionId: parentId, completed: true });
    if (missing.length === 0 && !createdHere) counts.skipped += 1;
  }
}
