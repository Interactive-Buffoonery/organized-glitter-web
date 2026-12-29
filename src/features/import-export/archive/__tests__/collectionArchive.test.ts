import { describe, expect, it, vi } from 'vitest';

import { createArchiveImportRecoveryStore } from '../archiveImportRecovery';
import { validateArchiveManifest } from '../archiveManifest';
import { createArchiveZipFromData, type ArchiveExportSourceData } from '../exportArchive';
import { readOrganizedGlitterArchive } from '../importArchive';
// pb-boundary-ignore: simulate network failures while exercising the real collection services
import { pb } from '@/lib/pocketbase';
import { collectionDecisions, restoreArchiveCollections } from '../restoreArchiveCollections';
import type { ArchiveCollection } from '../types';
import { prepareArchivePlan } from '../v3/pack';

const restoreKey = '00000000-0000-4000-8000-000000000001';
const secondKey = '00000000-0000-4000-8000-000000000002';
const emptySource: ArchiveExportSourceData = {
  projects: [],
  projectProgressNotes: [],
  coloringBooks: [],
  coloringPagesByBookId: {},
  coloringMediums: [],
  coloringPageProgressNotes: [],
};

const collection: ArchiveCollection = {
  restore_key: restoreKey,
  name: 'February',
  description: 'Works in progress',
  start_day: '2028-02-29',
  end_day: '2028-02-29',
  memberRefs: [],
};

describe('collection archive ZIP', () => {
  it.each([false, true])(
    'round trips memberships without owner IDs, including page tags and rules when present (%s)',
    async withTags => {
      const rules = withTags ? { autoProjectTag: 'Garden', autoPageTag: 'Garden' } : {};

      const memberRefs = ['project:kit', 'coloring-page:page'] as const;
      const { blob } = await createArchiveZipFromData({
        ...emptySource,
        pageTags: withTags ? new Map([['page', ['Garden', 'Spring']]]) : undefined,
        projects: [
          {
            id: 'kit',
            title: 'Cozy Cottage',
            status: 'stash',
            sourceUrl: 'example.com/kit',
            userId: 'old-owner',
            createdAt: '',
            updatedAt: '',
          },
        ],
        coloringBooks: [
          {
            id: 'book',
            title: 'Fairy Tales',
            userId: 'old-owner',
            publisherId: '',
            illustratorId: '',
            series: '',
            theme: '',
            isbn: '',
            edition: '',
            language: '',
            sourceUrl: 'Etsy, not a web address',
            datePurchased: '',
            dateReceived: '',
            dateStarted: '',
            dateCompleted: '',
            bookFormat: '',
            notes: '',
            coverImage: '',
            isMystery: false,
            status: 'in_stash',
            totalPages: 1,
            createdAt: '',
            updatedAt: '',
          },
        ],
        coloringPagesByBookId: {
          book: [
            {
              id: 'page',
              bookId: 'book',
              pageNumber: 1,
              status: 'not_started',
              photos: [],
              mediumIds: [],
              revealedSubject: '',
              revealedAt: '',
              startedAt: '',
              completedAt: '',
              createdAt: '',
              updatedAt: '',
            },
          ],
        },
        collections: [
          {
            id: 'old-collection',
            user: 'old-owner',
            ...collection,
            ...rules,
            memberRefs: [...memberRefs],
          },
          {
            id: 'another-old-collection',
            user: 'old-owner',
            ...collection,
            restore_key: secondKey,
          },
        ],
      });
      const { manifest } = await readOrganizedGlitterArchive(new File([blob], 'backup.zip'));
      expect(manifest.schemaVersion).toBe(withTags ? 8 : 6);
      expect(manifest.coloringBooks[0].pages[0].tags).toEqual(
        withTags ? ['Garden', 'Spring'] : undefined
      );
      expect(manifest.collections).toStrictEqual([
        { ...collection, ...rules, memberRefs: ['project:kit', 'coloring-page:page'] },
        { ...collection, restore_key: secondKey },
      ]);
      // Links are free text for books, so a malformed one must not block the backup.
      expect(manifest.diamondProjects[0].sourceUrl).toBe('example.com/kit');
      expect(manifest.coloringBooks[0].sourceUrl).toBe('Etsy, not a web address');
    }
  );

  it('blocks multipart packing when the source account has even an empty collection', async () => {
    await expect(
      prepareArchivePlan([], {
        backupId: restoreKey,
        exportedAt: '2028-02-29T00:00:00.000Z',
        sourceCollectionCount: 1,
      })
    ).rejects.toThrow(/multipart backups cannot include collections/i);
  });

  it.each<[unknown[], RegExp]>([
    [[collection, collection], /duplicate collection restore key/i],
    [[{ ...collection, restore_key: 'February' }], /invalid collection metadata/i],
    [[{ ...collection, start_day: '2027-02-29' }], /invalid collection date range/i],
    [[{ ...collection, end_day: '' }], /invalid collection date range/i],
    [[{ ...collection, end_day: '2028-02-28' }], /invalid collection date range/i],
    [[{ ...collection, memberRefs: ['project:missing'] }], /invalid collection member reference/i],
  ])('rejects an unsafe collection manifest before restore (%#)', (collections, error) => {
    expect(() =>
      validateArchiveManifest({
        source: 'organized-glitter',
        schemaVersion: 6,
        files: [],
        diamondProjects: [],
        coloringBooks: [],
        coloringMediums: [],
        warnings: [],
        collections,
      })
    ).toThrow(error);
  });

  it('retains a completed collection receipt on reload and isolates it by archive fingerprint', () => {
    const first = createArchiveImportRecoveryStore('archive-collection-owner', 'original');
    first.saveCollection(restoreKey, { collectionId: 'destination', completed: true });
    expect(
      createArchiveImportRecoveryStore('archive-collection-owner', 'original').getCollection(
        restoreKey
      )
    ).toStrictEqual({ collectionId: 'destination', completed: true });
    expect(
      createArchiveImportRecoveryStore('archive-collection-owner', 'later').getCollection(
        restoreKey
      )
    ).toBeUndefined();
  });
});

it('resumes only approved destinations and keeps deliberate skips apart from newly matched items', () => {
  const store = createArchiveImportRecoveryStore('restore-review', 'partial');
  store.saveCollection(restoreKey, {
    collectionId: 'saved',
    completed: false,
    approvedMembers: ['["project:kit","project:dest"]'],
    skippedRefs: ['coloring-page:skipped'],
  });
  const checkpoint = createArchiveImportRecoveryStore('restore-review', 'partial').getCollection(
    restoreKey
  );
  const decisions = collectionDecisions(checkpoint, 'saved');
  expect(decisions.action('project:kit', 'project:dest')).toBe('add');
  expect(decisions.action('coloring-page:skipped', 'page:dest')).toBe('skip');
  expect(decisions.action('project:other', 'project:dest')).toBe('review');
  expect(decisions.action('project:kit', 'project:changed')).toBe('review');
  expect(decisions.action('coloring-page:unmatched', 'page:other')).toBe('review');
});

it('asks again on retry if verification failed after a collection review', async () => {
  const parent = { ...collection, user: 'owner', id: 'saved', updated: 'before' };
  const exp = Math.floor(Date.now() / 1000) + 600;
  pb.authStore.save(`test.${btoa(JSON.stringify({ exp }))}.test`, {
    id: parent.user,
    verified: true,
  });
  // Interrupt only the verification request so recovery runs against the real archive service.
  const response = { items: [parent], page: 1, perPage: 2, totalPages: 1, totalItems: 1 };
  vi.spyOn(pb.collection('craft_collections'), 'getList')
    .mockResolvedValueOnce(response)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ ...response, items: [{ ...parent, updated: 'after', name: 'Renamed' }] });
  const projects = pb.collection('craft_collection_projects');
  vi.spyOn(projects, 'getFullList').mockResolvedValue([]);
  vi.spyOn(pb.collection('craft_collection_pages'), 'getFullList').mockResolvedValue([]);
  const add = vi.spyOn(projects, 'create').mockResolvedValue({ id: 'unexpected' });
  const confirm = vi.fn().mockResolvedValueOnce(['project:kit']).mockResolvedValue([]);
  const retry = () =>
    restoreArchiveCollections(
      {
        source: 'organized-glitter',
        schemaVersion: 6,
        exportedAt: '',
        files: [],
        warnings: [],
        coloringBooks: [],
        coloringMediums: [],
        diamondProjects: [
          {
            ref: 'project:skip',
            oldId: 'skip',
            title: 'Skipped',
            status: 'stash',
            tags: [],
            progressNotes: [],
          },
          {
            ref: 'project:kit',
            oldId: 'kit',
            title: 'Kit',
            status: 'stash',
            tags: [],
            progressNotes: [],
          },
        ],
        collections: [{ ...collection, memberRefs: ['project:kit', 'project:skip'] }],
      },
      {
        success: true,
        createdProjectCount: 0,
        createdColoringBookCount: 0,
        createdProgressNoteCount: 0,
        importedPhotoCount: 0,
        skippedRecordCount: 0,
        skippedPagePhotoCount: 0,
        deferredPagePhotoCount: 0,
        matchedExistingRecordCount: 1,
        archiveSchemaVersion: 6,
        refMap: { 'project:kit': 'dest', 'project:skip': 'other' },
        warnings: [],
        errors: [],
      },
      new Set(['project:kit', 'project:skip']),
      createArchiveImportRecoveryStore('owner', 'verification'),
      { userId: 'owner', assertSession: () => {}, confirm }
    );
  try {
    await retry();
    await retry();
    expect(add).not.toHaveBeenCalled();
    expect(
      confirm.mock.calls.map(([review]) => review.additions.map(({ ref }: { ref: string }) => ref))
    ).toStrictEqual([['project:kit', 'project:skip'], ['project:kit']]);
  } finally {
    vi.restoreAllMocks();
    pb.authStore.clear();
  }
});
