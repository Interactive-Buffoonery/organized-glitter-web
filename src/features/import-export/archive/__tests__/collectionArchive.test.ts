import { describe, expect, it } from 'vitest';

import { createArchiveImportRecoveryStore } from '../archiveImportRecovery';
import { validateArchiveManifest } from '../archiveManifest';
import { createArchiveZipFromData, type ArchiveExportSourceData } from '../exportArchive';
import { readOrganizedGlitterArchive } from '../importArchive';
import { collectionDecisions } from '../restoreArchiveCollections';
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
  it('round trips typed memberships and a separate same-name empty collection without owner or row IDs', async () => {
    const memberRefs = ['project:kit', 'coloring-page:page'] as const;
    const { blob } = await createArchiveZipFromData({
      ...emptySource,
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
        { id: 'old-collection', user: 'old-owner', ...collection, memberRefs: [...memberRefs] },
        { id: 'another-old-collection', user: 'old-owner', ...collection, restore_key: secondKey },
      ],
    });
    const { manifest } = await readOrganizedGlitterArchive(new File([blob], 'backup.zip'));
    expect(manifest.schemaVersion).toBe(6);
    expect(manifest.collections).toStrictEqual([
      { ...collection, memberRefs: ['project:kit', 'coloring-page:page'] },
      { ...collection, restore_key: secondKey },
    ]);
    // Links are free text for books, so a malformed one must not block the backup.
    expect(manifest.diamondProjects[0].sourceUrl).toBe('example.com/kit');
    expect(manifest.coloringBooks[0].sourceUrl).toBe('Etsy, not a web address');
  });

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
