import { ArchiveRestoreSignInError } from '@/services/pocketbase/archiveColorKeys.service';
import JSZip from 'jszip';
import imageCompression from 'browser-image-compression';
import { ClientResponseError } from 'pocketbase';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('browser-image-compression', () => ({
  default: vi.fn(async (file: File) => file),
}));

const { serviceMocks, mockCaptureException } = vi.hoisted(() => ({
  mockCaptureException: vi.fn(),
  serviceMocks: {
    auth: {
      isAuthenticated: vi.fn(),
      getCurrentUser: vi.fn(),
      getCurrentUserId: vi.fn(),
    },
    archiveFilesService: {
      getPrivateFileToken: vi.fn(),
      restoreDiamondProject: vi.fn(),
      restoreColoringPageMetadata: vi.fn(),
      restoreColoringBookBatch: vi.fn(),
      reconcileColoringBookMetrics: vi.fn(),
    },
    pocketbase: {
      collection: vi.fn(),
      resolveFileUrl: vi.fn(
        (collectionName: string, recordId: string, filename: string) =>
          `https://pb.example/api/files/${collectionName}/${recordId}/${filename}`
      ),
    },
    projectsService: {
      getAllForUser: vi.fn(),
      create: vi.fn(),
    },
    progressNotesService: {
      listForUser: vi.fn(),
      listAllForUser: vi.fn(),
      create: vi.fn(),
    },
    coloringService: {
      listBooks: vi.fn(),
      listAllBooks: vi.fn(),
      listPages: vi.fn(),
      listAllPages: vi.fn(),
      listAllPagesByBook: vi.fn(),
      createBook: vi.fn(),
      updatePage: vi.fn(),
    },
    coloringMediumsService: {
      listColoringMediums: vi.fn(),
      createColoringMedium: vi.fn(),
    },
    coloringPageProgressNotesService: {
      listForUser: vi.fn(),
      listAllForUser: vi.fn(),
      listByPage: vi.fn(),
      create: vi.fn(),
    },
    bookPublishersService: {
      createIfNotExists: vi.fn(),
    },
    bookIllustratorsService: {
      createIfNotExists: vi.fn(),
    },
    coloringTagService: {
      listColoringTags: vi.fn(),
      createColoringTag: vi.fn(),
      syncBookTags: vi.fn(),
    },
    archiveColorKeysService: { list: vi.fn().mockResolvedValue([]), restore: vi.fn() },
    colorReferencesService: {
      list: vi.fn().mockResolvedValue([]),
      restore: vi.fn(),
    },
    companiesService: {
      findByName: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock('@/services/analytics-escape-hatch', () => ({
  capture: vi.fn(),
  captureException: mockCaptureException,
}));

vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: { token: '', record: null, onChange: vi.fn(() => vi.fn()) },
    collection: serviceMocks.pocketbase.collection,
    filter: (expr: string) => expr,
  },
  resolveFileUrl: serviceMocks.pocketbase.resolveFileUrl,
}));

vi.mock('@/services/pocketbase/archiveColorKeys.service', async importOriginal => ({
  ...(await importOriginal<typeof import('@/services/pocketbase/archiveColorKeys.service')>()),
  ArchiveColorKeysService: serviceMocks.archiveColorKeysService,
}));

vi.mock('@/services/pocketbase/colorReferences.service', () => ({
  ColorReferencesService: serviceMocks.colorReferencesService,
}));

vi.mock('@/services/auth', () => serviceMocks.auth);

vi.mock('@/services/pocketbase/companies.service', () => ({
  CompaniesService: serviceMocks.companiesService,
}));

vi.mock('@/services/pocketbase/archiveFiles.service', () => ({
  ArchiveFilesService: serviceMocks.archiveFilesService,
}));

vi.mock('@/services/pocketbase/projects.service', () => ({
  projectsService: serviceMocks.projectsService,
}));

vi.mock('@/services/pocketbase/progressNotes.service', () => ({
  ProgressNotesService: serviceMocks.progressNotesService,
}));

vi.mock('@/services/pocketbase/coloring.service', () => ({
  ColoringService: serviceMocks.coloringService,
}));

vi.mock('@/services/pocketbase/coloringMediums.service', () => ({
  ColoringMediumsService: serviceMocks.coloringMediumsService,
}));

vi.mock('@/services/pocketbase/coloringPageProgressNotes.service', () => ({
  ColoringPageProgressNotesService: serviceMocks.coloringPageProgressNotesService,
}));

vi.mock('@/services/pocketbase/bookPublishers.service', () => ({
  BookPublishersService: serviceMocks.bookPublishersService,
}));

vi.mock('@/services/pocketbase/bookIllustrators.service', () => ({
  BookIllustratorsService: serviceMocks.bookIllustratorsService,
}));

vi.mock('@/services/pocketbase/coloringTags.service', () => ({
  ColoringTagService: serviceMocks.coloringTagService,
}));

import { createArchiveImportRecoveryStore } from '@/features/import-export/archive/archiveImportRecovery';
import { validateArchiveManifest } from '@/features/import-export/archive/archiveManifest';
import type {
  ArchiveExportSourceData,
  CreateArchiveZipOptions,
} from '@/features/import-export/archive/exportArchive';
import {
  createArchiveZipFromData,
  exportArchiveZip,
} from '@/features/import-export/archive/exportArchive';
import {
  importArchiveBundle,
  importOrganizedGlitterArchive,
  type ArchiveImportAdapter,
} from '@/features/import-export/archive/importArchive';
import type {
  ArchiveColoringPage,
  ArchiveDiamondProject,
  OrganizedGlitterArchiveManifestV1,
} from '@/features/import-export/archive/types';
import type { ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import type { ColorReference } from '@/services/pocketbase/colorReferences.service';

const navigatorLocksDescriptor = Object.getOwnPropertyDescriptor(navigator, 'locks');
Object.defineProperty(navigator, 'locks', {
  configurable: true,
  value: {
    request: vi.fn((_name: string, callback: (lock: Lock | null) => unknown) => callback(null)),
  } as unknown as LockManager,
});

afterAll(() => {
  if (navigatorLocksDescriptor) Object.defineProperty(navigator, 'locks', navigatorLocksDescriptor);
  else delete (navigator as Navigator & { locks?: LockManager }).locks;
});

function validManifest(
  overrides: Partial<OrganizedGlitterArchiveManifestV1> = {}
): OrganizedGlitterArchiveManifestV1 {
  return {
    schemaVersion: 1,
    exportedAt: '2026-05-20T00:00:00.000Z',
    source: 'organized-glitter',
    files: [],
    diamondProjects: [],
    coloringMediums: [],
    coloringBooks: [],
    warnings: [],
    ...overrides,
  };
}

function archiveDiamondProject(
  overrides: Partial<ArchiveDiamondProject> = {}
): ArchiveDiamondProject {
  return {
    ref: 'project:session-project',
    oldId: 'session-project',
    title: 'Session project',
    status: 'progress',
    tags: [],
    progressNotes: [],
    ...overrides,
  };
}

async function roundTripProject(
  project: ArchiveExportSourceData['projects'][number],
  options?: CreateArchiveZipOptions
) {
  const { blob } = await createArchiveZipFromData(
    {
      projects: [project],
      projectProgressNotes: [],
      coloringBooks: [],
      coloringPagesByBookId: {},
      coloringMediums: [],
      coloringPageProgressNotes: [],
    },
    options
  );
  const zip = await JSZip.loadAsync(blob);
  const manifest = validateArchiveManifest(
    JSON.parse(await zip.file('manifest.json')!.async('string'))
  );
  const createDiamondProject = vi.fn().mockResolvedValue({ id: 'restored-project' });
  const result = await importArchiveBundle(
    { zip, manifest, warnings: [] },
    makeImportAdapter({ createDiamondProject })
  );
  return { zip, manifest, result, createDiamondProject };
}

function archiveColoringPage(pageNumber: number): ArchiveColoringPage {
  return {
    ref: `coloring-page:old-page-${pageNumber}`,
    oldId: `old-page-${pageNumber}`,
    pageNumber,
    status: 'not_started',
    mediumRefs: [],
    photoPaths: [],
    progressNotes: [],
  };
}

function makeColoringPage(overrides: Partial<ColoringPageDTO> = {}): ColoringPageDTO {
  return {
    id: 'page-1',
    bookId: 'book-1',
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
    ...overrides,
  };
}

function snapshotForTest() {
  return {
    status: 'not_started' as const,
    mediumIds: [],
    revealedSubject: '',
    revealedAt: '',
    startedAt: '',
    completedAt: '',
  };
}

function makeImportAdapter(overrides: Partial<ArchiveImportAdapter> = {}): ArchiveImportAdapter {
  return {
    listExistingProjects: vi.fn().mockResolvedValue([]),
    createDiamondProject: vi.fn(),
    addDiamondTags: vi.fn(),
    listDiamondProgressNotes: vi.fn().mockResolvedValue([]),
    createDiamondProgressNote: vi.fn(),
    listExistingColoringBooks: vi.fn().mockResolvedValue([]),
    createColoringBook: vi.fn(),
    addColoringBookTags: vi.fn(),
    listColoringMediums: vi.fn().mockResolvedValue([]),
    createColoringMedium: vi.fn(),
    listColoringPages: vi.fn().mockResolvedValue([]),
    restoreColoringPageMetadata: vi.fn(),
    reconcileColoringBookMetrics: vi.fn(),
    appendColoringPagePhotos: vi.fn(),
    listColoringPageProgressNotes: vi.fn().mockResolvedValue([]),
    createColoringPageProgressNote: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCaptureException.mockClear();
  serviceMocks.auth.isAuthenticated.mockReturnValue(true);
  serviceMocks.auth.getCurrentUser.mockReturnValue({ id: 'user-1' });
  serviceMocks.auth.getCurrentUserId.mockReturnValue('user-1');
  serviceMocks.companiesService.findByName.mockReset();
  serviceMocks.companiesService.create.mockReset();
  serviceMocks.archiveFilesService.getPrivateFileToken.mockResolvedValue('private-file-token');
  serviceMocks.pocketbase.resolveFileUrl.mockImplementation(
    (collectionName: string, recordId: string, filename: string) =>
      `https://pb.example/api/files/${collectionName}/${recordId}/${filename}`
  );
  serviceMocks.projectsService.getAllForUser.mockResolvedValue([]);
  serviceMocks.progressNotesService.listForUser.mockResolvedValue({
    items: [],
    totalItems: 0,
    totalPages: 0,
  });
  serviceMocks.progressNotesService.listAllForUser.mockResolvedValue([]);
  serviceMocks.coloringService.listBooks.mockResolvedValue({
    items: [],
    totalItems: 0,
    totalPages: 0,
    page: 1,
    perPage: 5000,
  });
  serviceMocks.coloringService.listAllBooks.mockResolvedValue([]);
  serviceMocks.coloringService.listPages.mockResolvedValue({
    items: [],
    totalItems: 0,
    totalPages: 0,
    page: 1,
    perPage: 1000,
  });
  serviceMocks.coloringService.listAllPages.mockResolvedValue([]);
  serviceMocks.coloringService.listAllPagesByBook.mockResolvedValue({});
  serviceMocks.coloringMediumsService.listColoringMediums.mockResolvedValue({
    items: [],
    totalItems: 0,
    totalPages: 0,
  });
  serviceMocks.coloringMediumsService.createColoringMedium.mockResolvedValue({
    id: 'new-medium',
    userId: 'user-1',
    name: 'Colored pencil',
    type: 'colored_pencil',
    brand: '',
    colorCount: 0,
    notes: '',
    createdAt: '',
    updatedAt: '',
  });
  serviceMocks.coloringPageProgressNotesService.listForUser.mockResolvedValue({
    items: [],
    totalItems: 0,
    totalPages: 0,
    page: 1,
    perPage: 5000,
  });
  serviceMocks.coloringPageProgressNotesService.listAllForUser.mockResolvedValue([]);
  serviceMocks.coloringPageProgressNotesService.listByPage.mockResolvedValue([]);
  serviceMocks.bookPublishersService.createIfNotExists.mockResolvedValue({ id: 'publisher-1' });
  serviceMocks.bookIllustratorsService.createIfNotExists.mockResolvedValue({ id: 'illustrator-1' });
  serviceMocks.coloringTagService.listColoringTags.mockResolvedValue({ data: [] });
  serviceMocks.coloringTagService.syncBookTags.mockResolvedValue({ data: undefined });
});

describe('archive manifest', () => {
  it('rejects unsafe paths', () => {
    expect(() =>
      validateArchiveManifest(
        validManifest({
          files: [
            {
              path: '../secret.jpg',
              role: 'project-cover',
              recordRef: 'project:old-1',
              field: 'image',
            },
          ],
        })
      )
    ).toThrow(/unsafe file path/i);

    expect(() =>
      validateArchiveManifest(
        validManifest({
          files: [
            {
              path: 'photos/%2e%2e/secret.jpg',
              role: 'project-cover',
              recordRef: 'project:old-1',
              field: 'image',
            },
          ],
        })
      )
    ).toThrow(/unsafe file path/i);

    expect(() =>
      validateArchiveManifest(
        validManifest({
          files: [
            {
              path: 'photos/%00secret.jpg',
              role: 'project-cover',
              recordRef: 'project:old-1',
              field: 'image',
            },
          ],
        })
      )
    ).toThrow(/unsafe file path/i);
  });
});

describe('archive export', () => {
  it('maps stored diamond project fields through the ZIP manifest and adapter', async () => {
    const project = {
      id: 'project-1',
      userId: 'user-1',
      title: 'Starry Fox',
      company: 'Diamond Co',
      artist: 'Avery',
      status: 'progress' as const,
      kitCategory: 'mini' as const,
      drillShape: 'round',
      width: 40,
      height: 50,
      totalDiamonds: 18000,
      colorCount: 42,
      datePurchased: '2025-01-01',
      dateReceived: '2025-01-02',
      dateStarted: '2025-01-03',
      dateCompleted: '2025-01-04',
      generalNotes: 'A note',
      sourceUrl: 'https://example.com/project',
      tags: [],
      imageUrl: '',
      createdAt: '',
      updatedAt: '',
    };
    const { manifest, result, createDiamondProject } = await roundTripProject(project);
    const archived = manifest.diamondProjects[0];
    expect(archived).toMatchObject({
      title: project.title,
      company: project.company,
      artist: project.artist,
      status: project.status,
      kitCategory: project.kitCategory,
      drillShape: project.drillShape,
      width: project.width,
      height: project.height,
      totalDiamonds: project.totalDiamonds,
      colorCount: project.colorCount,
      datePurchased: project.datePurchased,
      dateReceived: project.dateReceived,
      dateStarted: project.dateStarted,
      dateCompleted: project.dateCompleted,
      generalNotes: project.generalNotes,
      sourceUrl: project.sourceUrl,
    });
    expect(result.errors).toEqual([]);
    expect(createDiamondProject).toHaveBeenCalledWith(archived, undefined, undefined, []);
    expect(manifest.schemaVersion).toBe(2);
  });

  it('round trips kit cover album photos in order with a version older apps reject', async () => {
    const project = {
      id: 'project-1',
      userId: 'user-1',
      title: 'Album Fox',
      status: 'progress' as const,
      tags: [],
      imageUrl: 'cover_abc.jpg',
      album: ['first_old.png', 'second_old.jpg'],
      createdAt: '',
      updatedAt: '',
    };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      return new Response(url.slice(url.lastIndexOf('/') + 1, url.indexOf('?')), {
        headers: { 'content-type': 'image/png' },
      });
    });
    const { zip, manifest, result, createDiamondProject } = await roundTripProject(project, {
      fileToken: 'test-token',
      fetchImpl,
    });
    expect(manifest.schemaVersion).toBe(5);
    const albumPhotoPaths = [
      'photos/projects/project-1/album/1.png',
      'photos/projects/project-1/album/2.jpg',
    ];
    expect(manifest.diamondProjects[0].albumPhotoPaths).toEqual(albumPhotoPaths);
    expect(manifest.files.filter(file => file.role === 'project-album-photo')).toEqual(
      project.album.map((originalFilename, index) => ({
        path: albumPhotoPaths[index],
        role: 'project-album-photo',
        recordRef: 'project:project-1',
        field: 'album',
        originalFilename,
      }))
    );
    expect(await zip.file('photos/projects/project-1/album/1.png')!.async('string')).toBe(
      'first_old.png'
    );

    expect(result.errors).toEqual([]);
    expect(result.importedPhotoCount).toBe(3);
    const [, cover, , album] = createDiamondProject.mock.calls[0]!;
    expect(cover).toBeInstanceOf(File);
    expect(await Promise.all((album as File[]).map(file => file.text()))).toEqual(project.album);
  });

  it('restores a native re-export of the web project fixture', async () => {
    const fs = await import('node:fs/promises');
    const zip = await JSZip.loadAsync(await fs.readFile(`${__dirname}/fixtures/native-return.zip`));
    const manifest = validateArchiveManifest(
      JSON.parse(await zip.file('manifest.json')!.async('string'))
    );
    const createDiamondProject = vi.fn().mockResolvedValue({ id: 'returned-project' });
    const result = await importArchiveBundle(
      { zip, manifest, warnings: [] },
      makeImportAdapter({ createDiamondProject })
    );
    expect(result.errors).toEqual([]);
    expect(createDiamondProject).toHaveBeenCalledTimes(1);
    const restored = createDiamondProject.mock.calls[0]![0];
    expect(restored).toMatchObject({
      title: 'Starry Fox',
      company: 'Diamond Co',
      artist: 'Avery',
      status: 'progress',
      kitCategory: 'mini',
      drillShape: 'round',
      width: 40,
      height: 50,
      totalDiamonds: 18000,
      colorCount: 42,
      generalNotes: 'A note',
      sourceUrl: 'https://example.com/project',
      tags: [],
    });
    expect(
      [
        restored.datePurchased,
        restored.dateReceived,
        restored.dateStarted,
        restored.dateCompleted,
      ].map(value => value.slice(0, 10))
    ).toEqual(['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-04']);
    expect(manifest.warnings).toHaveLength(0);
  });

  it('aborts export when a related record changes during ZIP creation', async () => {
    serviceMocks.projectsService.getAllForUser.mockResolvedValue([]);
    serviceMocks.progressNotesService.listAllForUser
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 'late-note',
          projectId: 'project-1',
          content: 'Changed',
          date: '2026-05-20',
          createdAt: '',
          updatedAt: '',
        },
      ]);
    await expect(exportArchiveZip()).rejects.toThrow(/changed during export.*retry/i);
    expect(serviceMocks.projectsService.getAllForUser).toHaveBeenCalledTimes(2);
  });
});

describe('archive import', () => {
  it('creates records in dependency order and maps old refs to new IDs', async () => {
    const manifest = validManifest({
      diamondProjects: [
        {
          ref: 'project:old-project',
          oldId: 'old-project',
          title: 'Starry Fox',
          status: 'purchased',
          tags: ['Fantasy'],
          coverPhotoPath: 'photos/projects/old-project/cover.jpg',
          progressNotes: [
            {
              ref: 'project-note:old-note',
              oldId: 'old-note',
              content: 'Old note',
              date: '2024-05-10',
              imagePath: 'photos/projects/old-project/progress-notes/old-note.jpg',
            },
          ],
        },
      ],
      coloringMediums: [
        {
          ref: 'coloring-medium:old-medium',
          oldId: 'old-medium',
          name: 'Colored pencil',
          type: 'colored_pencil',
          brand: 'Prismacolor',
          colorCount: 48,
          notes: 'Archive medium',
        },
      ],
      coloringBooks: [
        {
          ref: 'coloring-book:old-book',
          oldId: 'old-book',
          title: 'Forest Animals',
          isMystery: false,
          status: 'in_stash',
          totalPages: 1,
          tags: [],
          pages: [
            {
              ref: 'coloring-page:old-page',
              oldId: 'old-page',
              pageNumber: 1,
              status: 'in_progress',
              mediumRefs: ['coloring-medium:old-medium'],
              photoPaths: ['photos/coloring-books/old-book/pages/1/1.jpg'],
              progressNotes: [
                {
                  ref: 'coloring-page-note:old-page-note',
                  oldId: 'old-page-note',
                  content: 'Page note',
                  date: '2024-05-11',
                },
              ],
            },
          ],
        },
      ],
    });
    const zip = new JSZip();
    zip.file('photos/projects/old-project/cover.jpg', new Blob(['cover']));
    zip.file('photos/projects/old-project/progress-notes/old-note.jpg', new Blob(['note']));
    zip.file('photos/coloring-books/old-book/pages/1/1.jpg', new Blob(['page']));
    const calls: string[] = [];
    const adapter: ArchiveImportAdapter = {
      listExistingProjects: vi.fn().mockResolvedValue([]),
      createDiamondProject: vi.fn().mockImplementation(async () => {
        calls.push('create-project');
        return { id: 'new-project' };
      }),
      addDiamondTags: vi.fn().mockImplementation(async projectId => {
        calls.push(`tags:${projectId}`);
      }),
      listDiamondProgressNotes: vi.fn().mockResolvedValue([]),
      createDiamondProgressNote: vi.fn().mockImplementation(async projectId => {
        calls.push(`project-note:${projectId}`);
        return { id: 'new-project-note' };
      }),
      listExistingColoringBooks: vi.fn().mockResolvedValue([]),
      createColoringBook: vi.fn().mockImplementation(async () => {
        calls.push('create-book');
        return { id: 'new-book' };
      }),
      addColoringBookTags: vi.fn().mockResolvedValue(undefined),
      listColoringMediums: vi.fn().mockResolvedValue([]),
      createColoringMedium: vi.fn().mockImplementation(async () => {
        calls.push('create-medium');
        return {
          id: 'new-medium',
          userId: 'user-1',
          name: 'Colored pencil',
          type: 'colored_pencil',
          brand: 'Prismacolor',
          colorCount: 48,
          notes: 'Archive medium',
          createdAt: '',
          updatedAt: '',
        };
      }),
      listColoringPages: vi.fn().mockResolvedValue([
        {
          id: 'new-page',
          bookId: 'new-book',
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
      ]),
      restoreColoringPageMetadata: vi.fn().mockImplementation(async input => {
        calls.push(`page-metadata:${input.pageId}`);
        return {
          id: input.pageId,
          bookId: 'new-book',
          pageNumber: 1,
          status: 'in_progress',
          photos: ['1.jpg'],
          mediumIds: [],
          revealedSubject: '',
          revealedAt: '',
          startedAt: '',
          completedAt: '',
          createdAt: '',
          updatedAt: '',
        };
      }),
      appendColoringPagePhotos: vi.fn().mockImplementation(async pageId => {
        calls.push(`page-photos:${pageId}`);
        return {
          id: pageId,
          bookId: 'new-book',
          pageNumber: 1,
          status: 'in_progress',
          photos: ['1.jpg'],
          mediumIds: [],
          revealedSubject: '',
          revealedAt: '',
          startedAt: '',
          completedAt: '',
          createdAt: '',
          updatedAt: '',
        };
      }),
      listColoringPageProgressNotes: vi.fn().mockResolvedValue([]),
      createColoringPageProgressNote: vi.fn().mockImplementation(async pageId => {
        calls.push(`page-note:${pageId}`);
        return { id: 'new-page-note' };
      }),
    };

    const result = await importArchiveBundle({ zip, manifest, warnings: [] }, adapter);

    expect(result.createdProjectCount).toBe(1);
    expect(result.createdColoringBookCount).toBe(1);
    expect(result.importedPhotoCount).toBe(3);
    expect(result.refMap).toMatchObject({
      'project:old-project': 'new-project',
      'project-note:old-note': 'new-project-note',
      'coloring-book:old-book': 'new-book',
      'coloring-medium:old-medium': 'new-medium',
      'coloring-page:old-page': 'new-page',
      'coloring-page-note:old-page-note': 'new-page-note',
    });
    expect(calls).toEqual([
      'create-medium',
      'create-project',
      'tags:new-project',
      'project-note:new-project',
      'create-book',
      'page-metadata:new-page',
      'page-photos:new-page',
      'page-note:new-page',
    ]);
    expect(adapter.restoreColoringPageMetadata).toHaveBeenCalledWith({
      pageId: 'new-page',
      baseline: expect.objectContaining({ status: 'not_started' }),
      intended: expect.objectContaining({
        status: 'in_progress',
        mediumIds: ['new-medium'],
      }),
    });
    expect(adapter.appendColoringPagePhotos).toHaveBeenCalledWith('new-page', [expect.any(File)]);
  });

  it('retains tags across multiple matches to the same surviving book', async () => {
    const data = colorReferenceExportData(makeColoringPage(), []);
    data.coloringBooks = ['A', 'B'].map(name => ({
      ...data.coloringBooks[0],
      id: name,
      title: 'Forest',
      tags: [
        { id: name, userId: 'user-1', name, slug: name, color: '', createdAt: '', updatedAt: '' },
      ],
    }));
    data.coloringPagesByBookId = {};
    const { blob, manifest } = await createArchiveZipFromData(data);
    const zip = await JSZip.loadAsync(blob);
    const adapter = makeImportAdapter({
      listExistingColoringBooks: vi
        .fn()
        .mockResolvedValue([{ id: 'saved', title: 'Forest', tags: ['B'] }]),
    });
    const result = await importArchiveBundle({ zip, manifest, warnings: [] }, adapter);
    expect(result.matchedExistingRecordCount).toBe(2);
    expect(vi.mocked(adapter.addColoringBookTags).mock.calls[1]).toStrictEqual([
      'saved',
      ['B', 'A'],
    ]);
  });

  it.each(['project', 'book'])('keeps literal pipes inside %s match fields', async kind => {
    const title = 'A|https://x.com/';
    const manifest = validManifest(
      kind === 'project'
        ? {
            diamondProjects: [archiveDiamondProject({ title, ref: 'source' })],
          }
        : {
            coloringBooks: [
              {
                ref: 'source',
                oldId: 'book',
                title,
                isMystery: false,
                status: 'in_stash',
                totalPages: 1,
                tags: [],
                pages: [],
              },
            ],
          }
    );
    const adapter = makeImportAdapter({
      listExistingProjects: vi
        .fn()
        .mockResolvedValue([{ id: 'existing', title: 'A', sourceUrl: 'https://x.com/|' }]),
      listExistingColoringBooks: vi
        .fn()
        .mockResolvedValue([{ id: 'existing', title: 'A', publisher: 'https://x.com/|' }]),
      createDiamondProject: vi.fn().mockResolvedValue({ id: 'new' }),
      createColoringBook: vi.fn().mockResolvedValue({ id: 'new', title }),
    });
    const result = await importArchiveBundle({ zip: new JSZip(), manifest, warnings: [] }, adapter);
    expect(result.refMap.source).toBe('new');
  });

  it('does not remap a missing confirmed recovery target to a natural match', async () => {
    const manifest = validManifest({
      diamondProjects: [
        {
          ref: 'project:missing-target',
          oldId: 'missing-target',
          title: 'Same kit',
          sourceUrl: 'https://example.com/same-kit',
          status: 'purchased',
          tags: [],
          progressNotes: [],
        },
      ],
    });
    const recoveryStore = createArchiveImportRecoveryStore('user-1', 'missing-target', null);
    recoveryStore.saveProject('project:missing-target', {
      projectId: 'deleted-project',
      isArchiveCreated: true,
      creationConfirmed: true,
      tagsRestored: true,
    });
    const adapter = makeImportAdapter({
      listExistingProjects: vi.fn().mockResolvedValue([
        {
          id: 'other-project',
          title: 'Same kit',
          sourceUrl: 'https://example.com/same-kit',
        },
      ]),
    });

    const result = await importArchiveBundle(
      { zip: new JSZip(), manifest, warnings: [] },
      adapter,
      recoveryStore
    );

    expect(result.success).toBe(false);
    expect(result.errors).toEqual([
      'Archive recovery target for project:missing-target ("Same kit") no longer exists. The record was not merged with another project.',
    ]);
    expect(result.refMap['project:missing-target']).toBeUndefined();
    expect(adapter.createDiamondProject).not.toHaveBeenCalled();
  });

  it('defers a project with a missing album photo until a repaired archive is retried', async () => {
    const albumPhotoPaths = ['photos/album/first.jpg', 'photos/album/second.jpg'];
    const affected = archiveDiamondProject({
      ref: 'project:incomplete-album',
      title: 'Incomplete album',
      albumPhotoPaths,
    });
    const valid = archiveDiamondProject({ ref: 'project:valid-album', title: 'Valid album' });
    const existing = archiveDiamondProject({
      ref: 'project:existing-album',
      title: 'Existing album',
      albumPhotoPaths: ['photos/album/existing-missing.jpg'],
    });
    const manifest = validManifest({
      schemaVersion: 5,
      diamondProjects: [affected, valid, existing],
    });
    const zip = new JSZip();
    zip.file(albumPhotoPaths[0], new Blob(['first photo']));
    const projects = [{ id: 'existing-project', title: 'Existing album', album: ['saved photo'] }];
    const adapter = makeImportAdapter({
      listExistingProjects: async () => projects,
      createDiamondProject: async (project, _cover, id, album = []) => {
        const created = {
          id: id || project.oldId,
          title: project.title,
          album: await Promise.all(album.map(file => file.text())),
        };
        projects.push(created);
        return created;
      },
    });
    const recoveryStore = createArchiveImportRecoveryStore('user-1', 'missing-album-photo', null);

    const first = await importArchiveBundle(
      { zip, manifest, warnings: [] },
      adapter,
      recoveryStore
    );

    expect(first.success).toBe(false);
    expect(first.createdProjectCount).toBe(1);
    expect(mockCaptureException).toHaveBeenCalledExactlyOnceWith(
      expect.any(Error),
      expect.objectContaining({
        operation: 'restore_project_album_photo',
        archive_schema_version: 5,
      })
    );
    expect(JSON.stringify(mockCaptureException.mock.calls)).not.toContain('second.jpg');
    expect(first.errors).toStrictEqual([
      'Album photo is missing from this archive: photos/album/second.jpg. Repair the archive and retry this project.',
    ]);
    expect(projects.map(project => project.title)).toStrictEqual(['Existing album', 'Valid album']);
    expect(recoveryStore.getProject(affected.ref)?.creationConfirmed).toBe(false);

    zip.file(albumPhotoPaths[1], new Blob(['second photo']));
    const retry = await importArchiveBundle(
      { zip, manifest, warnings: [] },
      adapter,
      recoveryStore
    );

    expect(retry.errors).toStrictEqual([]);
    expect(retry.createdProjectCount).toBe(1);
    expect(retry.importedPhotoCount).toBe(2);
    expect(projects.map(({ title, album }) => ({ title, album }))).toStrictEqual([
      { title: 'Existing album', album: ['saved photo'] },
      { title: 'Valid album', album: [] },
      { title: 'Incomplete album', album: ['first photo', 'second photo'] },
    ]);
    expect(recoveryStore.getProject(affected.ref)?.creationConfirmed).toBe(true);
  });

  it('appends only missing archive page photos on retry', async () => {
    const manifest = validManifest({
      coloringBooks: [
        {
          ref: 'coloring-book:old-book',
          oldId: 'old-book',
          title: 'Retry Book',
          isMystery: false,
          status: 'in_stash',
          totalPages: 1,
          tags: [],
          pages: [
            {
              ref: 'coloring-page:old-page',
              oldId: 'old-page',
              pageNumber: 1,
              status: 'completed',
              mediumRefs: [],
              photoPaths: [
                'photos/coloring-books/old-book/pages/1/1.jpg',
                'photos/coloring-books/old-book/pages/1/2.jpg',
              ],
              progressNotes: [],
            },
          ],
        },
      ],
    });
    const zip = new JSZip();
    zip.file('photos/coloring-books/old-book/pages/1/1.jpg', new Blob(['first']));
    zip.file('photos/coloring-books/old-book/pages/1/2.jpg', new Blob(['second']));
    const appendColoringPagePhotos = vi.fn().mockResolvedValue({
      id: 'current-page',
      bookId: 'current-book',
      pageNumber: 1,
      status: 'completed',
      photos: ['existing.jpg', '2.jpg'],
      mediumIds: [],
      revealedSubject: '',
      revealedAt: '',
      startedAt: '',
      completedAt: '',
      createdAt: '',
      updatedAt: '',
    });
    const adapter: ArchiveImportAdapter = {
      listExistingProjects: vi.fn().mockResolvedValue([]),
      createDiamondProject: vi.fn(),
      addDiamondTags: vi.fn(),
      listDiamondProgressNotes: vi.fn(),
      createDiamondProgressNote: vi.fn(),
      listExistingColoringBooks: vi.fn().mockResolvedValue([
        {
          id: 'current-book',
          title: 'Retry Book',
        },
      ]),
      createColoringBook: vi.fn(),
      addColoringBookTags: vi.fn(),
      listColoringMediums: vi.fn().mockResolvedValue([]),
      createColoringMedium: vi.fn(),
      listColoringPages: vi.fn().mockResolvedValue([
        {
          id: 'current-page',
          bookId: 'current-book',
          pageNumber: 1,
          status: 'completed',
          photos: ['existing.jpg'],
          mediumIds: [],
          revealedSubject: '',
          revealedAt: '',
          startedAt: '',
          completedAt: '',
          createdAt: '',
          updatedAt: '',
        },
      ]),
      restoreColoringPageMetadata: vi.fn(),
      appendColoringPagePhotos,
      listColoringPageProgressNotes: vi.fn().mockResolvedValue([]),
      createColoringPageProgressNote: vi.fn(),
    };

    const result = await importArchiveBundle({ zip, manifest, warnings: [] }, adapter);

    expect(result.importedPhotoCount).toBe(1);
    expect(result.skippedRecordCount).toBe(1);
    expect(result.skippedPagePhotoCount).toBe(1);
    expect(result.warnings).toContainEqual({
      code: 'skipped-existing-coloring-page-photos',
      message: 'Page 1: skipped 1 of 2 archived photos because this page already has 1 photo',
      recordRef: 'coloring-page:old-page',
    });
    expect(adapter.restoreColoringPageMetadata).not.toHaveBeenCalled();
    expect(appendColoringPagePhotos).toHaveBeenCalledWith('current-page', [
      expect.objectContaining({ name: '2.jpg' }),
    ]);
  });

  async function pagePhotoFailureFixture() {
    const photoPaths = Array.from({ length: 9 }, (_, index) => `photos/page/${index + 1}.jpg`);
    const zip = new JSZip();
    for (const path of photoPaths) zip.file(path, new Uint8Array([1]));
    const manifest = validManifest({
      coloringBooks: [
        {
          ref: 'coloring-book:photo-failure',
          oldId: 'photo-failure',
          title: 'Photo failure book',
          isMystery: false,
          status: 'in_stash',
          totalPages: 1,
          tags: [],
          pages: [
            {
              ...archiveColoringPage(1),
              photoPaths,
              colorReference: {
                ref: 'coloring-color-reference:prefix',
                notes: 'Keep reference',
                photoPaths: [],
              },
              colorKeys: [
                {
                  ref: 'coloring-color-key:prefix',
                  position: 0,
                  symbol: 'A',
                  code: '',
                  color_name: '',
                  swatch: '',
                  tried: [],
                  note: '',
                  created: '',
                  updated: '',
                },
              ],
              progressNotes: [
                {
                  ref: 'coloring-page-note:after-photos',
                  oldId: 'after-photos',
                  content: 'Keep the journal',
                  date: '2026-05-20',
                },
              ],
            },
          ],
        },
      ],
    });
    const storedPage = makeColoringPage({ id: 'new-page' });
    const adapter = makeImportAdapter({
      createColoringBook: vi
        .fn()
        .mockResolvedValue({ id: 'new-book', title: 'Photo failure book' }),
      listColoringPages: vi.fn().mockResolvedValue([storedPage]),
      appendColoringPagePhotos: vi.fn().mockImplementation(async (_, files: File[]) => {
        storedPage.photos.push(...files.map(file => file.name));
        return storedPage;
      }),
      restoreColorReference: vi
        .fn()
        .mockResolvedValue({ referenceId: 'new-reference', addedPhotoCount: 0 }),
      restoreColorKeys: vi.fn().mockResolvedValue({
        outcome: 'created',
        refMap: { 'coloring-color-key:prefix': 'new-key' },
      }),
      createColoringPageProgressNote: vi.fn().mockResolvedValue({ id: 'new-note' }),
    });
    return { zip, manifest, adapter, storedPage };
  }

  // Isolate compression output here: a real browser compressor cannot deterministically
  // produce an oversized result or fail only the middle file in every environment.
  it.each(
    [1, 3, 4, 5, 8, 9].flatMap(position =>
      ['oversized output', 'compression failure'].map(failure => ({ position, failure }))
    )
  )('preserves prefix at photo $position with $failure', async ({ position, failure }) => {
    const { zip, manifest, adapter, storedPage } = await pagePhotoFailureFixture();
    if (failure === 'compression failure') {
      zip.file(`photos/page/${position}.jpg`, new Uint8Array(6 * 1024 * 1024));
    }
    vi.mocked(imageCompression).mockImplementation(async file => {
      if (file.name === `${position}.jpg`) {
        if (failure === 'compression failure') throw new Error('Cannot decode image');
        return new File([new Uint8Array(10 * 1024 * 1024 + 1)], file.name, {
          type: 'image/jpeg',
        });
      }
      return file;
    });
    try {
      const result = await importArchiveBundle({ zip, manifest, warnings: [] }, adapter);
      expect(
        vi
          .mocked(adapter.appendColoringPagePhotos)
          .mock.calls.flatMap(([, files]) => files.map(file => file.name))
      ).toEqual(Array.from({ length: position - 1 }, (_, i) => `${i + 1}.jpg`));
      expect(result).toMatchObject({
        success: false,
        importedPhotoCount: position - 1,
        deferredPagePhotoCount: 10 - position,
        createdColoringBookCount: 1,
        createdProgressNoteCount: 1,
        skippedRecordCount: 0,
        skippedPagePhotoCount: 0,
        refMap: {
          'coloring-book:photo-failure': 'new-book',
          'coloring-page:old-page-1': 'new-page',
          'coloring-page-note:after-photos': 'new-note',
        },
      });
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).toContain(`photos/page/${position}.jpg`);
      expect(result.errors[0]).toContain(
        failure === 'compression failure' ? 'Image compression failed' : '10MB upload limit'
      );
      expect(result.warnings).toContainEqual(
        expect.objectContaining({
          code: 'failed-coloring-page-photo-preparation',
          path: `photos/page/${position}.jpg`,
          recordRef: 'coloring-page:old-page-1',
        })
      );
      expect(adapter.restoreColorReference).toHaveBeenCalledOnce();
      expect(adapter.restoreColorKeys).toHaveBeenCalledOnce();
      const prefix = Array.from({ length: position - 1 }, (_, i) => `${i + 1}.jpg`);
      expect(storedPage.photos).toEqual(prefix);
      vi.mocked(adapter.listExistingColoringBooks).mockResolvedValue([
        { id: 'new-book', title: 'Photo failure book' },
      ]);
      vi.mocked(adapter.appendColoringPagePhotos).mockClear();
      const persistent = await importArchiveBundle({ zip, manifest, warnings: [] }, adapter);
      expect(persistent.success).toBe(false);
      expect(persistent.importedPhotoCount).toBe(0);
      expect(persistent.deferredPagePhotoCount).toBe(10 - position);
      expect(adapter.appendColoringPagePhotos).not.toHaveBeenCalled();
      expect(storedPage.photos).toEqual(prefix);
      vi.mocked(imageCompression).mockImplementation(async file => file);
      const repaired = await importArchiveBundle({ zip, manifest, warnings: [] }, adapter);
      expect(repaired.errors).toEqual([]);
      expect(repaired.importedPhotoCount).toBe(10 - position);
      expect(storedPage.photos).toEqual(Array.from({ length: 9 }, (_, i) => `${i + 1}.jpg`));
      expect(storedPage.photos[0]).toBe('1.jpg');
    } finally {
      vi.mocked(imageCompression).mockImplementation(async file => file);
    }
  });

  it('continues restoring later pages after preparation failure', async () => {
    const { zip, manifest, adapter } = await pagePhotoFailureFixture();
    zip.file('photos/later.jpg', new Uint8Array([1]));
    manifest.coloringBooks[0].pages.push({
      ...archiveColoringPage(2),
      photoPaths: ['photos/later.jpg'],
    });
    vi.mocked(adapter.listColoringPages).mockResolvedValue([
      makeColoringPage({ id: 'new-page' }),
      makeColoringPage({ id: 'later-page', pageNumber: 2 }),
    ]);
    vi.mocked(imageCompression).mockImplementation(async file => {
      if (file.name === '3.jpg') return new File([new Uint8Array(10 * 1024 * 1024 + 1)], file.name);
      return file;
    });
    try {
      const result = await importArchiveBundle({ zip, manifest, warnings: [] }, adapter);
      expect(result.importedPhotoCount).toBe(3);
      expect(result.deferredPagePhotoCount).toBe(7);
      expect(adapter.appendColoringPagePhotos).toHaveBeenLastCalledWith('later-page', [
        expect.objectContaining({ name: 'later.jpg' }),
      ]);
      expect(result.refMap['coloring-page:old-page-2']).toBe('later-page');
    } finally {
      vi.mocked(imageCompression).mockImplementation(async file => file);
    }
  });

  it('does not count a lost append response and resumes from the stored prefix', async () => {
    const { zip, manifest, adapter, storedPage } = await pagePhotoFailureFixture();
    vi.mocked(adapter.appendColoringPagePhotos).mockImplementationOnce(async (_, files) => {
      storedPage.photos.push(...files.map(file => file.name));
      throw new Error('Response lost');
    });
    const first = await importArchiveBundle({ zip, manifest, warnings: [] }, adapter);
    expect(first.importedPhotoCount).toBe(0);
    expect(first.success).toBe(false);
    expect(adapter.appendColoringPagePhotos).toHaveBeenCalledOnce();
    expect(adapter.createColoringPageProgressNote).not.toHaveBeenCalled();
    vi.mocked(adapter.listExistingColoringBooks).mockResolvedValue([
      { id: 'new-book', title: 'Photo failure book' },
    ]);
    const retry = await importArchiveBundle({ zip, manifest, warnings: [] }, adapter);
    expect(retry.errors).toEqual([]);
    expect(retry.importedPhotoCount).toBe(5);
    expect(storedPage.photos).toEqual(Array.from({ length: 9 }, (_, i) => `${i + 1}.jpg`));
  });

  it('stops later page photo batches after a backend append failure', async () => {
    const { zip, manifest, adapter } = await pagePhotoFailureFixture();
    vi.mocked(adapter.appendColoringPagePhotos).mockRejectedValue(new Error('Backend unavailable'));
    const result = await importArchiveBundle({ zip, manifest, warnings: [] }, adapter);
    expect(adapter.appendColoringPagePhotos).toHaveBeenCalledTimes(1);
    expect(result.success).toBe(false);
    expect(result.importedPhotoCount).toBe(0);
    expect(result.errors).toEqual(['Page 1 in Photo failure book: Backend unavailable']);
    expect(adapter.createColoringPageProgressNote).not.toHaveBeenCalled();
  });

  async function sessionArchiveZip(
    overrides: Partial<OrganizedGlitterArchiveManifestV1>,
    photoPaths: string[] = []
  ): Promise<File> {
    const zip = new JSZip();
    for (const path of photoPaths) zip.file(path, new Blob([path]));
    zip.file('manifest.json', JSON.stringify(validManifest({ schemaVersion: 2, ...overrides })));
    return new File([await zip.generateAsync({ type: 'blob' })], 'session.zip');
  }

  async function sessionArchiveFile(): Promise<File> {
    return sessionArchiveZip({
      coloringMediums: [
        {
          ref: 'coloring-medium:session-medium',
          oldId: 'session-medium',
          name: 'Session medium',
          type: 'colored_pencil',
        },
      ],
      coloringBooks: [
        {
          ref: 'coloring-book:session-book',
          oldId: 'session-book',
          title: 'Session Book',
          isMystery: false,
          status: 'in_stash',
          totalPages: 1,
          tags: [],
          pages: [],
        },
      ],
    });
  }

  it('stops a legacy import when the signed-in account changes mid-import', async () => {
    const file = await sessionArchiveFile();
    let currentUserId = 'user-1';
    serviceMocks.coloringMediumsService.listColoringMediums.mockImplementation(async () => {
      currentUserId = 'user-2';
      return { items: [], totalItems: 0, totalPages: 0 };
    });

    await expect(
      importOrganizedGlitterArchive(file, {
        userId: 'user-1',
        getCurrentUserId: () => currentUserId,
      })
    ).rejects.toThrow('The signed-in account changed during archive import');

    expect(serviceMocks.coloringMediumsService.createColoringMedium).not.toHaveBeenCalled();
    expect(serviceMocks.archiveFilesService.restoreColoringBookBatch).not.toHaveBeenCalled();
    expect(serviceMocks.coloringService.createBook).not.toHaveBeenCalled();
  });

  it('stops a legacy import once its signal is aborted', async () => {
    const file = await sessionArchiveFile();
    const controller = new AbortController();
    serviceMocks.coloringMediumsService.listColoringMediums.mockImplementation(async () => {
      controller.abort();
      return { items: [], totalItems: 0, totalPages: 0 };
    });

    await expect(
      importOrganizedGlitterArchive(file, {
        userId: 'user-1',
        signal: controller.signal,
        getCurrentUserId: () => 'user-1',
      })
    ).rejects.toThrow('Archive import was cancelled');

    expect(serviceMocks.coloringMediumsService.createColoringMedium).not.toHaveBeenCalled();
    expect(serviceMocks.archiveFilesService.restoreColoringBookBatch).not.toHaveBeenCalled();
    expect(serviceMocks.coloringService.createBook).not.toHaveBeenCalled();
  });

  it('does not start a legacy import with an already aborted signal', async () => {
    const file = await sessionArchiveFile();
    const controller = new AbortController();
    controller.abort();

    await expect(
      importOrganizedGlitterArchive(file, {
        userId: 'user-1',
        signal: controller.signal,
        getCurrentUserId: () => 'user-1',
      })
    ).rejects.toThrow('Archive import was cancelled');

    expect(navigator.locks.request).not.toHaveBeenCalled();
    expect(serviceMocks.projectsService.getAllForUser).not.toHaveBeenCalled();
  });

  async function sessionBookArchiveFile(
    totalPages: number,
    page: Partial<ArchiveColoringPage> = {}
  ): Promise<File> {
    serviceMocks.archiveFilesService.restoreColoringBookBatch.mockImplementation(
      async (formData: FormData) => {
        const firstPage = Number(formData.get('firstPage'));
        return {
          bookId: 'session-book',
          created: firstPage === 1,
          pages: Array.from({ length: Number(formData.get('pageCount')) }, (_, index) =>
            makeColoringPage({
              id: `session-page-${firstPage + index}`,
              bookId: 'session-book',
              pageNumber: firstPage + index,
            })
          ),
        };
      }
    );
    serviceMocks.archiveFilesService.restoreColoringPageMetadata.mockResolvedValue(undefined);
    return sessionArchiveZip(
      {
        coloringBooks: [
          {
            ref: 'coloring-book:session-batches',
            oldId: 'session-batches',
            title: 'Session Batches',
            isMystery: false,
            status: 'in_stash',
            totalPages,
            tags: [],
            pages: [{ ...archiveColoringPage(1), ...page }],
          },
        ],
      },
      [...(page.photoPaths ?? []), ...(page.colorReference?.photoPaths ?? [])]
    );
  }

  it.each(['publisher', 'illustrator'] as const)(
    'does not create a %s under a new account after its lookup',
    async field => {
      const [{ BookPublishersService }, { BookIllustratorsService }] = await Promise.all([
        vi.importActual<typeof import('@/services/pocketbase/bookPublishers.service')>(
          '@/services/pocketbase/bookPublishers.service'
        ),
        vi.importActual<typeof import('@/services/pocketbase/bookIllustrators.service')>(
          '@/services/pocketbase/bookIllustrators.service'
        ),
      ]);
      serviceMocks.bookPublishersService.createIfNotExists.mockImplementation(
        BookPublishersService.createIfNotExists.bind(BookPublishersService)
      );
      serviceMocks.bookIllustratorsService.createIfNotExists.mockImplementation(
        BookIllustratorsService.createIfNotExists.bind(BookIllustratorsService)
      );
      let currentUserId = 'user-1';
      serviceMocks.auth.getCurrentUserId.mockImplementation(() => currentUserId);
      const create = vi.fn();
      serviceMocks.pocketbase.collection.mockReturnValue({
        getFirstListItem: vi.fn(async () => {
          currentUserId = 'user-2';
          throw new ClientResponseError({ status: 404 });
        }),
        create,
      });
      const file = await sessionArchiveZip({
        schemaVersion: 2,
        coloringBooks: [
          {
            ref: 'coloring-book:session-taxonomy',
            oldId: 'session-taxonomy',
            title: 'Session Taxonomy',
            isMystery: false,
            status: 'in_stash',
            totalPages: 1,
            [field]: 'Session Name',
            tags: [],
            pages: [],
          },
        ],
      });

      await expect(
        importOrganizedGlitterArchive(file, {
          userId: 'user-1',
          getCurrentUserId: () => currentUserId,
        })
      ).rejects.toThrow('The signed-in account changed during archive import');

      expect(create).not.toHaveBeenCalled();
      expect(serviceMocks.archiveFilesService.restoreColoringBookBatch).not.toHaveBeenCalled();
      expect(serviceMocks.coloringService.createBook).not.toHaveBeenCalled();
    }
  );

  it('does not create a diamond project when the account changes during taxonomy lookup', async () => {
    const file = await sessionArchiveZip({
      schemaVersion: 2,
      diamondProjects: [archiveDiamondProject({ company: 'Session Company' })],
    });

    let currentUserId = 'user-1';
    serviceMocks.companiesService.findByName.mockImplementation(async () => {
      currentUserId = 'user-2';
      return { id: 'company-1' };
    });

    await expect(
      importOrganizedGlitterArchive(file, {
        userId: 'user-1',
        getCurrentUserId: () => currentUserId,
      })
    ).rejects.toThrow('The signed-in account changed during archive import');

    expect(serviceMocks.archiveFilesService.restoreDiamondProject).not.toHaveBeenCalled();
  });

  it('sends album photos with the restored diamond project', async () => {
    const albumPhotoPaths = [
      'photos/projects/album-project/album/1.jpg',
      'photos/projects/album-project/album/2.jpg',
    ];
    const file = await sessionArchiveZip(
      {
        schemaVersion: 5,
        diamondProjects: [archiveDiamondProject({ albumPhotoPaths })],
      },
      albumPhotoPaths
    );
    serviceMocks.archiveFilesService.restoreDiamondProject.mockResolvedValue({
      id: 'restored-album-project',
      status: 'progress',
    });

    await importOrganizedGlitterArchive(file, {
      userId: 'user-1',
      getCurrentUserId: () => 'user-1',
    });

    const form = serviceMocks.archiveFilesService.restoreDiamondProject.mock
      .calls[0]![0] as FormData;
    expect(form.get('image')).toBeNull();
    expect(await Promise.all((form.getAll('album') as File[]).map(photo => photo.text()))).toEqual(
      albumPhotoPaths
    );
  });

  it.each([
    [
      'too many album photos',
      { albumPhotoPaths: Array.from({ length: 21 }, (_, i) => `photos/a/${i}.jpg`) },
      /20 album photos/,
    ],
    ['an unsafe album path', { albumPhotoPaths: ['../secret.jpg'] }, /unsafe file path/],
  ])('rejects a manifest with %s', (_label, overrides, message) => {
    expect(() =>
      validateArchiveManifest(
        validManifest({
          schemaVersion: 5,
          diamondProjects: [archiveDiamondProject(overrides)],
        })
      )
    ).toThrow(message);
  });

  it('stops coloring book page batches once the import is cancelled', async () => {
    const file = await sessionBookArchiveFile(200);
    const controller = new AbortController();
    const restoreBatch = serviceMocks.archiveFilesService.restoreColoringBookBatch;
    const respond = restoreBatch.getMockImplementation()!;
    restoreBatch.mockImplementation(async (formData: FormData) => {
      controller.abort();
      return respond(formData);
    });

    await expect(
      importOrganizedGlitterArchive(file, {
        userId: 'user-1',
        signal: controller.signal,
        getCurrentUserId: () => 'user-1',
      })
    ).rejects.toThrow('Archive import was cancelled');

    expect(restoreBatch).toHaveBeenCalledTimes(1);
  });

  it('stops page photo batches once the import is cancelled', async () => {
    const photoPaths = Array.from({ length: 5 }, (_, index) => `photos/session/${index}.jpg`);
    const file = await sessionBookArchiveFile(1, { status: 'completed', photoPaths });
    const controller = new AbortController();
    serviceMocks.coloringService.updatePage.mockImplementation(async () => {
      controller.abort();
      return makeColoringPage({ id: 'session-page-1' });
    });

    await expect(
      importOrganizedGlitterArchive(file, {
        userId: 'user-1',
        signal: controller.signal,
        getCurrentUserId: () => 'user-1',
      })
    ).rejects.toThrow('Archive import was cancelled');

    expect(serviceMocks.coloringService.updatePage).toHaveBeenCalledTimes(1);
  });

  it('stops color reference photo restores when the account changes', async () => {
    const file = await sessionBookArchiveFile(1, {
      colorReference: {
        ref: 'coloring-color-reference:session',
        notes: '001',
        photoPaths: ['swatches/one.png', 'swatches/two.png'],
      },
    });
    let currentUserId = 'user-1';
    serviceMocks.colorReferencesService.restore.mockImplementation(async () => {
      currentUserId = 'user-2';
      return { referenceId: 'reference-1', addedPhotoCount: 1 };
    });

    await expect(
      importOrganizedGlitterArchive(file, {
        userId: 'user-1',
        getCurrentUserId: () => currentUserId,
      })
    ).rejects.toThrow('The signed-in account changed during archive import');

    expect(serviceMocks.colorReferencesService.restore).toHaveBeenCalledTimes(1);
  });

  it('reconciles coloring book metrics from final stored page states after conflicts', async () => {
    const manifest = validManifest({
      coloringBooks: [
        {
          ref: 'coloring-book:metrics',
          oldId: 'metrics',
          title: 'Metrics Book',
          isMystery: false,
          status: 'in_progress',
          totalPages: 2,
          tags: [],
          pages: [
            { ...archiveColoringPage(1), status: 'completed' },
            { ...archiveColoringPage(2), status: 'completed' },
          ],
        },
      ],
    });
    const firstPage = makeColoringPage({
      id: 'page-1',
      bookId: 'archive-book',
      pageNumber: 1,
      status: 'in_progress',
      revealedSubject: 'Independent edit',
      createdAt: '2026-09-05T12:00:00.000Z',
      updatedAt: '2026-09-05T12:05:00.000Z',
    });
    const secondPage = makeColoringPage({
      id: 'page-2',
      bookId: 'archive-book',
      pageNumber: 2,
      status: 'completed',
    });
    const recoveryStore = createArchiveImportRecoveryStore('user-1', 'metrics-test');
    recoveryStore.saveBook('coloring-book:metrics', {
      bookId: 'archive-book',
      pages: {
        'coloring-page:old-page-1': {
          pageId: 'page-1',
          baseline: { ...snapshotForTest(), updatedAt: '2026-09-05T12:00:00.000Z' },
          intended: { ...snapshotForTest(), status: 'completed' },
        },
      },
    });
    const events: string[] = [];
    const adapter = makeImportAdapter({
      listExistingColoringBooks: vi.fn().mockResolvedValue([]),
      getArchiveColoringBookId: vi.fn().mockResolvedValue('archive-book'),
      restoreArchiveColoringBook: vi.fn().mockResolvedValue({
        bookId: 'archive-book',
        created: false,
        pages: [firstPage, secondPage],
      }),
      reconcileColoringBookMetrics: vi.fn().mockImplementation(async bookId => {
        events.push(`reconcile:${bookId}`);
      }),
    });

    const result = await importArchiveBundle(
      {
        zip: new JSZip(),
        manifest,
        warnings: [],
        archiveFingerprint: 'c'.repeat(64),
      },
      adapter,
      recoveryStore
    );

    expect(result.success).toBe(false);
    expect(result.warnings).toContainEqual(
      expect.objectContaining({ code: 'coloring-page-metadata-conflict' })
    );
    expect(adapter.reconcileColoringBookMetrics).toHaveBeenCalledOnce();
    expect(adapter.reconcileColoringBookMetrics).toHaveBeenCalledWith('archive-book');
    expect(events).toEqual(['reconcile:archive-book']);
    expect(recoveryStore.getBook('coloring-book:metrics')).toMatchObject({
      bookId: 'archive-book',
    });
  });
});

function colorReferenceExportData(
  page: ColoringPageDTO,
  references: Array<Pick<ColorReference, 'id' | 'kind' | 'notes' | 'photos'>>
): ArchiveExportSourceData {
  return {
    projects: [],
    projectProgressNotes: [],
    coloringMediums: [],
    coloringPageProgressNotes: [],
    coloringBooks: [
      {
        id: 'book-1',
        userId: 'user-1',
        title: 'Swatch fixture',
        publisherId: '',
        illustratorId: '',
        series: '',
        theme: '',
        isbn: '',
        edition: '',
        language: '',
        sourceUrl: '',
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
    coloringPagesByBookId: { 'book-1': [page] },
    colorReferences: references.map(reference => ({
      user: 'user-1',
      page: page.id,
      created: '',
      updated: '',
      collectionId: 'refs',
      collectionName: 'coloring_page_color_references',
      restore_key: '',
      upload_receipts: null,
      ...reference,
    })),
  };
}

describe('color reference archive round trips', () => {
  it.each(
    (['strip', 'swatch'] as const).flatMap(kind =>
      [
        { notes: '', photos: ['one.png', 'two.png'], addedPhotoCount: 2 },
        { notes: '', photos: ['one.png', 'two.png'], addedPhotoCount: 0 },
        { notes: '  001\nBR 709 + RY 08  ', photos: [] },
        { notes: '  001\nBR 709 + RY 08  ', photos: ['one.png', 'two.png'] },
      ].map(row => ({ kind, ...row }))
    )
  )(
    'round trips notes and sheets without page/progress photos: %j',
    async ({ kind, notes, photos, addedPhotoCount = photos.length }) => {
      const page = makeColoringPage();
      const data = colorReferenceExportData(page, [{ id: 'reference-1', kind, notes, photos }]);
      const { blob, manifest } = await createArchiveZipFromData(data, {
        fileToken: 'test-token',
        fetchImpl: vi.fn(
          async () => new Response('sheet bytes', { headers: { 'content-type': 'image/png' } })
        ),
      });
      expect(manifest.schemaVersion).toBe(2);
      expect(manifest.files.every(file => file.role === 'coloring-swatch-photo')).toBe(true);
      expect(manifest.coloringBooks[0].pages[0].photoPaths).toEqual([]);
      expect(manifest.coloringBooks[0].pages[0].progressNotes).toEqual([]);
      const zip = await JSZip.loadAsync(blob);
      const restoredManifest = validateArchiveManifest(
        JSON.parse(await zip.file('manifest.json')!.async('string'))
      );
      const restore = vi
        .fn()
        .mockResolvedValue({ referenceId: 'restored-reference', addedPhotoCount });
      const adapter = makeImportAdapter({
        createColoringBook: vi.fn().mockResolvedValue({ id: 'new-book' }),
        listColoringPages: vi
          .fn()
          .mockResolvedValue([makeColoringPage({ id: 'new-page', bookId: 'new-book' })]),
        restoreColorReference: restore,
      });
      const result = await importArchiveBundle(
        { zip, manifest: restoredManifest, warnings: [], archiveFingerprint: 'fixture-archive' },
        adapter
      );
      expect(result.errors).toEqual([]);
      expect(result.refMap['coloring-color-reference:reference-1']).toBe('restored-reference');
      expect(result.importedPhotoCount).toBe(addedPhotoCount);
      expect(restore).toHaveBeenCalledWith(
        'new-page',
        notes,
        expect.any(Array),
        expect.any(Function),
        kind === 'strip'
          ? 'fixture-archive:coloring-page:page-1'
          : 'fixture-archive:coloring-page:page-1:swatch',
        kind
      );
      const [, , restoredPhotoPaths, loadPhoto] = restore.mock.calls[0] as [
        string,
        string,
        string[],
        (path: string) => Promise<File>,
        string,
        string,
      ];
      expect(restoredPhotoPaths).toHaveLength(photos.length);
      for (const path of restoredPhotoPaths) {
        const file = await loadPhoto(path);
        expect(
          await new Promise<string>(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.readAsText(file);
          })
        ).toBe('sheet bytes');
      }
      expect(adapter.appendColoringPagePhotos).not.toHaveBeenCalled();
      expect(adapter.createColoringPageProgressNote).not.toHaveBeenCalled();
    }
  );

  it('keeps strip and swatch photos apart on one page', async () => {
    const page = makeColoringPage();
    const data = colorReferenceExportData(page, [
      { id: 'strip-1', kind: 'swatch', notes: 'Picked', photos: ['sheet.png'] },
      { id: 'strip-0', kind: 'strip', notes: 'Printed', photos: ['strip.png', 'strip2.png'] },
    ]);
    const { blob } = await createArchiveZipFromData(data, {
      fileToken: 'test-token',
      fetchImpl: vi.fn(
        async () => new Response('bytes', { headers: { 'content-type': 'image/png' } })
      ),
    });
    const zip = await JSZip.loadAsync(blob);
    const manifest = validateArchiveManifest(
      JSON.parse(await zip.file('manifest.json')!.async('string'))
    );
    const archivedPage = manifest.coloringBooks[0].pages[0];
    expect(archivedPage.colorReference).toMatchObject({
      ref: 'coloring-color-reference:strip-0',
      notes: 'Printed',
    });
    expect(archivedPage.colorReference?.photoPaths).toHaveLength(2);
    expect(archivedPage.swatchReference).toMatchObject({
      ref: 'coloring-color-reference:strip-1',
      notes: 'Picked',
    });
    expect(archivedPage.swatchReference?.photoPaths).toEqual([
      expect.stringContaining('/swatch-sheets/1.png'),
    ]);
    const restore = vi
      .fn()
      .mockResolvedValueOnce({ referenceId: 'new-strip', addedPhotoCount: 2 })
      .mockResolvedValueOnce({ referenceId: 'new-swatch', addedPhotoCount: 1 });
    const adapter = makeImportAdapter({
      createColoringBook: vi.fn().mockResolvedValue({ id: 'new-book' }),
      listColoringPages: vi
        .fn()
        .mockResolvedValue([makeColoringPage({ id: 'new-page', bookId: 'new-book' })]),
      restoreColorReference: restore,
    });
    const result = await importArchiveBundle(
      { zip, manifest, warnings: [], archiveFingerprint: 'both' },
      adapter
    );
    expect(result.errors).toEqual([]);
    expect(restore.mock.calls.map(call => [call[1], call[4], call[5]])).toEqual([
      ['Printed', 'both:coloring-page:page-1', 'strip'],
      ['Picked', 'both:coloring-page:page-1:swatch', 'swatch'],
    ]);
    expect(result.refMap).toMatchObject({
      'coloring-color-reference:strip-0': 'new-strip',
      'coloring-color-reference:strip-1': 'new-swatch',
    });
    expect(result.importedPhotoCount).toBe(3);
  });

  it('rejects an archive whose strip and swatch share a reference', () => {
    const reference = { ref: 'coloring-color-reference:same', notes: '', photoPaths: [] };
    expect(() =>
      validateArchiveManifest(
        validManifest({
          coloringBooks: [
            {
              ref: 'coloring-book:dup',
              oldId: 'dup',
              title: 'Dup',
              isMystery: false,
              status: 'in_stash',
              totalPages: 1,
              tags: [],
              pages: [
                {
                  ...archiveColoringPage(1),
                  colorReference: reference,
                  swatchReference: reference,
                },
              ],
            },
          ],
        })
      )
    ).toThrow('duplicate color reference');
  });
});

describe('color key archives', () => {
  const key = {
    id: 'key000000000001',
    page: 'page-1',
    user: 'source-user',
    position: 0,
    symbol: 'r:abc123def456ghi',
    code: '001',
    color_name: 'Rose',
    swatch: '#ff00aa',
    tried: ['002'],
    note: '  keep spacing  ',
    created: '2026-01-01 00:00:00.000Z',
    updated: '2026-02-01 00:00:00.000Z',
  };

  const source = (pages = [makeColoringPage()]): ArchiveExportSourceData => {
    return {
      projects: [],
      projectProgressNotes: [],
      coloringMediums: [],
      coloringPageProgressNotes: [],
      coloringBooks: [
        {
          id: 'book-1',
          userId: 'user-1',
          title: 'Swatch fixture',
          publisherId: '',
          illustratorId: '',
          series: '',
          theme: '',
          isbn: '',
          edition: '',
          language: '',
          sourceUrl: '',
          datePurchased: '',
          dateReceived: '',
          dateStarted: '',
          dateCompleted: '',
          bookFormat: '',
          notes: '',
          coverImage: '',
          isMystery: false,
          status: 'in_stash',
          totalPages: pages.length,
          createdAt: '',
          updatedAt: '',
        },
      ],
      coloringPagesByBookId: { 'book-1': pages },
      colorKeys: pages.map((page, index) => ({ ...key, id: `key${index}`, page: page.id })),
    };
  };
  it('exports page keys, skips orphan keys, preserves placeholders and remaps restores', async () => {
    const data = source();
    data.colorKeys = [key, { ...key, id: 'orphan', page: 'absent-page' }];

    const { blob, manifest } = await createArchiveZipFromData(data);
    expect(manifest.schemaVersion).toBe(4);
    const { id, page: _page, user: _user, ...metadata } = key;
    expect(manifest.coloringBooks[0].pages[0].colorKeys).toEqual([
      { ref: `coloring-color-key:${id}`, ...metadata },
    ]);
    expect(JSON.stringify(manifest)).not.toContain('source-user');
    expect(JSON.stringify(manifest)).not.toContain('coloring_symbol_requests');
    const zip = await JSZip.loadAsync(blob);
    const parsed = validateArchiveManifest(
      JSON.parse(await zip.file('manifest.json')!.async('string'))
    );
    const restore = vi.fn().mockResolvedValue({
      outcome: 'created',
      refMap: { 'coloring-color-key:key000000000001': 'restored-key' },
    });
    const adapter = makeImportAdapter({
      createColoringBook: vi.fn().mockResolvedValue({ id: 'new-book' }),
      listColoringPages: vi
        .fn()
        .mockResolvedValue([makeColoringPage({ id: 'new-page', bookId: 'new-book' })]),
      restoreColorKeys: restore,
    });
    const bundle = { zip, manifest: parsed, warnings: [], archiveFingerprint: 'keys-fixture' };
    const result = await importArchiveBundle(bundle, adapter);
    expect(result.errors).toEqual([]);
    expect(restore).toHaveBeenCalledWith(
      'new-page',
      parsed.coloringBooks[0].pages[0].ref,
      parsed.coloringBooks[0].pages[0].colorKeys,
      'keys-fixture'
    );
    expect(result.refMap[`coloring-color-key:${id}`]).toBe('restored-key');
    await importArchiveBundle(bundle, adapter);
    expect(restore.mock.calls[1]).toEqual(restore.mock.calls[0]);
    parsed.coloringBooks[0].pages[0].colorKeys!.push({
      ...parsed.coloringBooks[0].pages[0].colorKeys![0],
      ref: 'coloring-color-key:second',
    });
    restore.mockClear();
    restore.mockResolvedValue({ outcome: 'skipped', refMap: {} });
    vi.mocked(adapter.listExistingColoringBooks).mockResolvedValue([
      { id: 'new-book', title: 'Swatch fixture', publisher: '', illustrator: '' },
    ]);
    const skipped = await importArchiveBundle(bundle, adapter);
    expect(skipped.errors).toEqual([]);
    expect(restore).toHaveBeenCalledOnce();
    expect(
      skipped.warnings.filter(warning => warning.code === 'skipped-existing-coloring-color-keys')
    ).toHaveLength(1);
    restore.mockRejectedValueOnce(new Error('Invalid or duplicate archive color key.'));
    const failed = await importArchiveBundle(bundle, adapter);
    expect(failed.errors).toEqual([
      'Color keys for page 1 in Swatch fixture could not be restored. Export again and retry.',
    ]);
    expect(mockCaptureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Import/export operation failed' }),
      expect.objectContaining({ operation: 'restore_coloring_color_key' })
    );
    restore.mockRejectedValueOnce(new ArchiveRestoreSignInError());
    const signedOut = await importArchiveBundle(bundle, adapter);
    expect(signedOut.errors).toEqual(['Sign in again to continue the restore.']);
    vi.mocked(adapter.listExistingColoringBooks).mockResolvedValue([]);
    const secondPage = {
      ...parsed.coloringBooks[0].pages[0],
      ref: 'coloring-page:second' as const,
      oldId: 'second',
      pageNumber: 2,
    };
    expect(() =>
      validateArchiveManifest({
        ...parsed,
        coloringBooks: [
          {
            ...parsed.coloringBooks[0],
            totalPages: 2,
            pages: [parsed.coloringBooks[0].pages[0], secondPage],
          },
        ],
      })
    ).toThrow('duplicate color key');
    await expect(
      createArchiveZipFromData({
        ...data,
        colorKeys: Array.from({ length: 501 }, (_, i) => ({ ...key, id: `limit${i}` })),
      })
    ).rejects.toThrow('Page 1 in Swatch fixture has more than 500 color keys.');
    delete parsed.coloringBooks[0].pages[0].colorKeys;
    parsed.schemaVersion = 2;
    restore.mockClear();
    vi.mocked(adapter.createColoringBook).mockClear();
    const oldResult = await importArchiveBundle(bundle, adapter);
    expect(oldResult.errors).toEqual([]);
    expect(oldResult.createdColoringBookCount).toBe(1);
    expect(adapter.createColoringBook).toHaveBeenCalledOnce();
    expect(oldResult.refMap[parsed.coloringBooks[0].pages[0].ref]).toBe('new-page');
    expect(restore).not.toHaveBeenCalled();
  });
  it.each([
    ['a changed archive', Object.assign(new Error('conflict'), { status: 409 })],
    ['an expired session', new ArchiveRestoreSignInError()],
  ])('stops the restore after %s', async (_, failure) => {
    const pages = [makeColoringPage(), makeColoringPage({ id: 'page-2', pageNumber: 2 })];
    const data = source(pages);
    data.coloringPageProgressNotes = [
      {
        id: 'coloring-note-1',
        pageId: 'page-1',
        content: 'after keys',
        date: '2026-05-02',
        createdAt: '',
        updatedAt: '',
      },
    ];
    const { blob } = await createArchiveZipFromData(data);
    const zip = await JSZip.loadAsync(blob);
    const manifest = validateArchiveManifest(
      JSON.parse(await zip.file('manifest.json')!.async('string'))
    );
    const restore = vi.fn().mockRejectedValue(failure);
    const adapter = makeImportAdapter({
      createColoringBook: vi.fn().mockResolvedValue({ id: 'new-book' }),
      listColoringPages: vi
        .fn()
        .mockResolvedValue([
          makeColoringPage({ id: 'new-page', bookId: 'new-book' }),
          makeColoringPage({ id: 'new-page-2', bookId: 'new-book', pageNumber: 2 }),
        ]),
      restoreColorKeys: restore,
    });
    const result = await importArchiveBundle(
      { zip, manifest, warnings: [], archiveFingerprint: 'keys-fixture' },
      adapter
    );
    expect(restore).toHaveBeenCalledOnce();
    expect(adapter.createColoringPageProgressNote).not.toHaveBeenCalled();
    expect(result.success).toBe(false);
    expect(result.errors).toHaveLength(1);
  });
});
