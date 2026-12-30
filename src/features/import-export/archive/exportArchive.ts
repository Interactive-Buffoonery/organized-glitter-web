import {
  ArchiveColorKeysService,
  type ArchiveColorKeyRecord,
} from '@/services/pocketbase/archiveColorKeys.service';
import { hasColorReferenceContent } from '@/schemas/colorReferenceSchema';
import {
  ColorReferencesService,
  type ColorReference,
  type ColorReferenceKind,
} from '@/services/pocketbase/colorReferences.service';
import JSZip from 'jszip';
import { ArchiveCollectionsService } from '@/services/pocketbase/archiveCollections.service';
import { validateArchiveManifest } from './archiveManifest';
import {
  COLLECTION_ARCHIVE_SCHEMA_VERSION,
  CRAFTING_ARCHIVE_SCHEMA_VERSION,
  TAG_ARCHIVE_SCHEMA_VERSION,
} from './archiveManifestJson';
import {
  CraftingStreakService,
  type CraftingDay,
} from '@/services/pocketbase/craftingStreak.service';
import {
  assertArchiveManifestRecordLimits,
  MAX_ARCHIVE_ENTRIES,
  MAX_ARCHIVE_ENTRY_BYTES,
} from '@/features/import-export/archive/archiveImportLimits';
import { MAX_ARCHIVE_MANIFEST_BYTES } from '@/features/import-export/archive/archiveZipRead';

import { Collections } from '@/types/pocketbase.types';
import type { Project } from '@/types/project';
import { getCurrentUser, isAuthenticated, onAuthChange } from '@/services/auth';
import { ArchiveFilesService } from '@/services/pocketbase/archiveFiles.service';
import { projectsService } from '@/services/pocketbase/projects.service';
import {
  ProgressNotesService,
  type ProgressNoteListItem,
} from '@/services/pocketbase/progressNotes.service';
import {
  ColoringService,
  type ColoringBookDTO,
  type ColoringPageDTO,
} from '@/services/pocketbase/coloring.service';
import {
  ColoringPageProgressNotesService,
  type ColoringPageProgressNoteListItem,
} from '@/services/pocketbase/coloringPageProgressNotes.service';
import { ColoringMediumsService } from '@/services/pocketbase/coloringMediums.service';
import type { ColoringMediumRecord } from '@/types/coloringMedium';
import {
  buildColoringPageCsvRows,
  coloringBooksToCsv,
  coloringPagesToCsv,
  COLORING_BOOK_METADATA_EXPAND,
  projectsToCsv,
} from '@/utils/csv/csvExport';
import type {
  ArchiveColoringBook,
  ArchiveColoringMedium,
  ArchiveColoringPage,
  ArchiveCollection,
  ArchiveDiamondProject,
  ArchiveFileEntry,
  ArchiveWarning,
  OrganizedGlitterArchiveManifestV1,
} from '@/features/import-export/archive/types';
import { fetchPocketBaseFile } from '@/features/import-export/archive/fileFetch';
import { createFileTokenSession } from '@/features/import-export/archive/fileTokenSession';
import { captureImportExportException } from '@/features/import-export/importExportTelemetry';
import { IMPORT_EXPORT_ARCHIVE_MAX_SIZE_BYTES } from '@/features/import-export/importExportFileLimits';
import { toDateOnly } from '@/features/import-export/dateOnly';
import { mapWithConcurrency } from '@/services/pocketbase/base/mapWithConcurrency';

// Bounded parallelism for archive file downloads. Fetching sequentially made large exports
// (e.g. color-reference swatches, which can add up to 100 files/page) cliff at documented limits.
const ARCHIVE_EXPORT_FETCH_CONCURRENCY = 6;

function addRestorableEntry(zip: JSZip, path: string, content: string | Blob): void {
  const byteLength =
    typeof content === 'string' ? new TextEncoder().encode(content).byteLength : content.size;
  if (byteLength > MAX_ARCHIVE_ENTRY_BYTES) {
    throw new Error(`Archive entry ${path} is too large to restore`);
  }
  zip.file(path, content, { createFolders: false });
}

export interface ArchiveExportSourceData {
  timezone?: string;
  pageTags?: Record<string, string[]>;
  craftingDays?: CraftingDay[];
  collections?: Array<ArchiveCollection & { id: string; user: string; updated?: string }>;
  colorReferences?: ColorReference[];
  colorKeys?: ArchiveColorKeyRecord[];
  projects: Project[];
  projectProgressNotes: ProgressNoteListItem[];
  coloringBooks: ColoringBookDTO[];
  coloringPagesByBookId: Record<string, ColoringPageDTO[]>;
  coloringMediums: ColoringMediumRecord[];
  coloringPageProgressNotes: ColoringPageProgressNoteListItem[];
}

export interface CreateArchiveZipOptions {
  exportedAt?: string;
  appVersion?: string;
  fetchImpl?: typeof fetch;
  fileToken?: string;
  maxArchiveBytes?: number;
  onProgress?: (progress: number) => void;
}

function getExtension(filename: string): string {
  return filename.match(/\.([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase() || 'jpg';
}

function makeProjectCoverPath(projectId: string, filename: string): string {
  return `photos/projects/${projectId}/cover.${getExtension(filename)}`;
}

function makeProjectAlbumPath(projectId: string, position: number, filename: string): string {
  return `photos/projects/${projectId}/album/${position}.${getExtension(filename)}`;
}

function makeProjectNotePath(projectId: string, noteId: string, filename: string): string {
  return `photos/projects/${projectId}/progress-notes/${noteId}.${getExtension(filename)}`;
}

function makeColoringBookCoverPath(bookId: string, filename: string): string {
  return `photos/coloring-books/${bookId}/cover.${getExtension(filename)}`;
}

function makeColoringPagePhotoPath(
  bookId: string,
  pageNumber: number,
  index: number,
  filename: string
): string {
  return `photos/coloring-books/${bookId}/pages/${pageNumber}/${index}.${getExtension(filename)}`;
}

function makeColoringPageNotePath(
  bookId: string,
  pageNumber: number,
  noteId: string,
  filename: string
): string {
  return `photos/coloring-books/${bookId}/pages/${pageNumber}/progress-notes/${noteId}.${getExtension(
    filename
  )}`;
}

function createArchiveManifestFromData(
  data: ArchiveExportSourceData,
  exportedAt: string,
  appVersion?: string
): OrganizedGlitterArchiveManifestV1 {
  const files: ArchiveFileEntry[] = [];
  const addPhotos = (
    filenames: string[],
    entry: Omit<ArchiveFileEntry, 'path' | 'originalFilename'>,
    makePath: (filename: string, position: number) => string
  ): string[] =>
    filenames.map((originalFilename, index) => {
      const path = makePath(originalFilename, index + 1);
      files.push({ ...entry, path, originalFilename });
      return path;
    });
  const notesByProject = new Map<string, ProgressNoteListItem[]>();
  const referencesByPageKind = new Map(
    data.colorReferences?.map(reference => [`${reference.page}:${reference.kind}`, reference])
  );
  const keysByPage = new Map<string, ArchiveColorKeyRecord[]>();
  for (const key of data.colorKeys ?? []) {
    const keys = keysByPage.get(key.page) ?? [];
    keys.push(key);
    keysByPage.set(key.page, keys);
  }
  const coloringNotesByPage = new Map<string, ColoringPageProgressNoteListItem[]>();

  data.projectProgressNotes.forEach(note => {
    const notes = notesByProject.get(note.projectId) ?? [];
    notes.push(note);
    notesByProject.set(note.projectId, notes);
  });

  data.coloringPageProgressNotes.forEach(note => {
    const notes = coloringNotesByPage.get(note.pageId) ?? [];
    notes.push(note);
    coloringNotesByPage.set(note.pageId, notes);
  });

  const coloringMediumById = new Map(data.coloringMediums.map(medium => [medium.id, medium]));
  const coloringMediums: ArchiveColoringMedium[] = data.coloringMediums.map(medium => ({
    ref: `coloring-medium:${medium.id}`,
    oldId: medium.id,
    name: medium.name,
    type: medium.type,
    brand: medium.brand,
    colorCount: medium.colorCount,
    notes: medium.notes,
  }));

  const diamondProjects: ArchiveDiamondProject[] = data.projects.map(project => {
    const projectRef = `project:${project.id}` as const;
    const coverPhotoPath = project.imageUrl
      ? makeProjectCoverPath(project.id, project.imageUrl)
      : undefined;

    if (coverPhotoPath && project.imageUrl) {
      files.push({
        path: coverPhotoPath,
        role: 'project-cover',
        recordRef: projectRef,
        field: 'image',
        originalFilename: project.imageUrl,
      });
    }

    const albumPhotoPaths = addPhotos(
      project.album ?? [],
      { role: 'project-album-photo', recordRef: projectRef, field: 'album' },
      (filename, position) => makeProjectAlbumPath(project.id, position, filename)
    );

    const progressNotes = (notesByProject.get(project.id) ?? []).map(note => {
      const noteRef = `project-note:${note.id}` as const;
      const imagePath = note.imageFilename
        ? makeProjectNotePath(project.id, note.id, note.imageFilename)
        : undefined;

      if (imagePath && note.imageFilename) {
        files.push({
          path: imagePath,
          role: 'project-progress-note',
          recordRef: noteRef,
          field: 'image',
          originalFilename: note.imageFilename,
        });
      }

      return {
        ref: noteRef,
        oldId: note.id,
        content: note.content,
        date: note.date,
        imagePath,
      };
    });

    return {
      ref: projectRef,
      oldId: project.id,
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
      tags: project.tags?.map(tag => tag.name) ?? [],
      coverPhotoPath,
      ...(albumPhotoPaths.length ? { albumPhotoPaths } : {}),
      progressNotes,
    };
  });

  const coloringBooks: ArchiveColoringBook[] = data.coloringBooks.map(book => {
    const bookRef = `coloring-book:${book.id}` as const;
    const coverPhotoPath = book.coverImage
      ? makeColoringBookCoverPath(book.id, book.coverImage)
      : undefined;

    if (coverPhotoPath && book.coverImage) {
      files.push({
        path: coverPhotoPath,
        role: 'coloring-book-cover',
        recordRef: bookRef,
        field: 'cover_image',
        originalFilename: book.coverImage,
      });
    }

    const pages: ArchiveColoringPage[] = (data.coloringPagesByBookId[book.id] ?? []).map(page => {
      const archiveReference = (kind: ColorReferenceKind, folder: string) => {
        const reference = referencesByPageKind.get(`${page.id}:${kind}`);
        return reference && hasColorReferenceContent(reference)
          ? {
              ref: `coloring-color-reference:${reference.id}` as const,
              notes: reference.notes,
              photoPaths: addPhotos(
                reference.photos,
                {
                  role: 'coloring-swatch-photo',
                  recordRef: `coloring-color-reference:${reference.id}`,
                  field: 'photos',
                },
                (filename, position) =>
                  `photos/coloring-books/${book.id}/pages/${page.pageNumber}/${folder}/${position}.${getExtension(filename)}`
              ),
            }
          : undefined;
      };
      // ponytail: the strip keeps its original `swatches/` folder so old and new exports match.
      const colorReference = archiveReference('strip', 'swatches');
      const swatchReference = archiveReference('swatch', 'swatch-sheets');
      const pageRef = `coloring-page:${page.id}` as const;
      const photoPaths = addPhotos(
        page.photos,
        { role: 'coloring-page-photo', recordRef: pageRef, field: 'photos' },
        (filename, position) =>
          makeColoringPagePhotoPath(book.id, page.pageNumber, position, filename)
      );

      const progressNotes = (coloringNotesByPage.get(page.id) ?? []).map(note => {
        const noteRef = `coloring-page-note:${note.id}` as const;
        const imagePath = note.imageFilename
          ? makeColoringPageNotePath(book.id, page.pageNumber, note.id, note.imageFilename)
          : undefined;

        if (imagePath && note.imageFilename) {
          files.push({
            path: imagePath,
            role: 'coloring-page-progress-note',
            recordRef: noteRef,
            field: 'image',
            originalFilename: note.imageFilename,
          });
        }

        return {
          ref: noteRef,
          oldId: note.id,
          content: note.content,
          date: note.date,
          imagePath,
        };
      });

      return {
        ref: pageRef,
        oldId: page.id,
        pageNumber: page.pageNumber,
        ...(data.pageTags?.[page.id]?.length ? { tags: data.pageTags[page.id] } : {}),
        status: page.status,
        mediumRefs: page.mediumIds
          .filter(mediumId => coloringMediumById.has(mediumId))
          .map(mediumId => `coloring-medium:${mediumId}` as const),
        revealedSubject: page.revealedSubject,
        revealedAt: page.revealedAt,
        startedAt: page.startedAt,
        completedAt: page.completedAt,
        photoPaths,
        colorReference,
        swatchReference,
        colorKeys: keysByPage.get(page.id)?.map(key => ({
          ref: `coloring-color-key:${key.id}` as const,
          position: key.position,
          symbol: key.symbol,
          code: key.code,
          color_name: key.color_name,
          swatch: key.swatch,
          tried: key.tried,
          note: key.note,
          created: key.created,
          updated: key.updated,
        })),
        progressNotes,
      };
    });

    return {
      ref: bookRef,
      oldId: book.id,
      title: book.title,
      publisher: book.publisherName,
      illustrator: book.illustratorName,
      series: book.series,
      theme: book.theme,
      isbn: book.isbn,
      publicationYear: book.publicationYear,
      edition: book.edition,
      language: book.language,
      sourceUrl: book.sourceUrl,
      datePurchased: book.datePurchased,
      dateReceived: book.dateReceived,
      dateStarted: book.dateStarted,
      dateCompleted: book.dateCompleted,
      bookFormat: book.bookFormat,
      notes: book.notes,
      isMystery: book.isMystery,
      status: book.status,
      totalPages: book.totalPages,
      completedPages: book.completedPages,
      completionPercentage: book.completionPercentage,
      lastActivityAt: book.lastActivityAt,
      tags: book.tags?.map(tag => tag.name) ?? [],
      coverPhotoPath,
      pages,
    };
  });

  const craftingDays = data.craftingDays?.map(({ day, craft = '', projects = [], pages = [] }) => ({
    day,
    craft,
    memberRefs: [
      ...projects.map(id => `project:${id}` as const),
      ...pages.map(id => `coloring-page:${id}` as const),
    ],
  }));
  const collections = data.collections?.map(
    ({
      restore_key,
      name,
      description,
      start_day,
      end_day,
      memberRefs,
      autoProjectTag,
      autoPageTag,
    }) => ({
      ...(autoProjectTag ? { autoProjectTag } : {}),
      ...(autoPageTag ? { autoPageTag } : {}),
      restore_key,
      name,
      description,
      start_day,
      end_day,
      memberRefs,
    })
  );
  const schemaVersion = diamondProjects.some(project => project.albumPhotoPaths)
    ? 5
    : coloringBooks.some(book => book.pages.some(page => page.colorKeys?.length))
      ? 4
      : 2;
  return {
    schemaVersion:
      collections?.some(row => row.autoProjectTag || row.autoPageTag) ||
      coloringBooks.some(book => book.pages.some(page => page.tags?.length))
        ? TAG_ARCHIVE_SCHEMA_VERSION
        : craftingDays?.length
          ? CRAFTING_ARCHIVE_SCHEMA_VERSION
          : collections?.length
            ? COLLECTION_ARCHIVE_SCHEMA_VERSION
            : schemaVersion,
    ...(craftingDays?.length ? { craftingDays } : {}),
    ...(collections?.length ? { collections } : {}),
    exportedAt,
    appVersion,
    source: 'organized-glitter',
    files,
    diamondProjects,
    coloringMediums,
    coloringBooks,
    warnings: [],
  };
}

export async function createArchiveZipFromData(
  data: ArchiveExportSourceData,
  options: CreateArchiveZipOptions = {}
): Promise<{
  blob: Blob;
  manifest: OrganizedGlitterArchiveManifestV1;
  warnings: ArchiveWarning[];
}> {
  const exportedAt = options.exportedAt ?? new Date().toISOString();
  const manifest = createArchiveManifestFromData(data, exportedAt, options.appVersion);
  if (manifest.schemaVersion >= COLLECTION_ARCHIVE_SCHEMA_VERSION)
    validateArchiveManifest(manifest);
  else assertArchiveManifestRecordLimits(manifest);
  if (manifest.files.length + 4 > MAX_ARCHIVE_ENTRIES) {
    throw new Error('Archive contains too many entries to restore');
  }
  const zip = new JSZip();
  const warnings: ArchiveWarning[] = [];

  addRestorableEntry(zip, 'diamond-projects.csv', projectsToCsv(data.projects));
  addRestorableEntry(zip, 'coloring-books.csv', coloringBooksToCsv(data.coloringBooks));
  addRestorableEntry(
    zip,
    'coloring-pages.csv',
    coloringPagesToCsv(
      buildColoringPageCsvRows({
        books: data.coloringBooks,
        pagesByBookId: data.coloringPagesByBookId,
        pageTags: data.pageTags,
        coloringMediums: data.coloringMediums,
        coloringPageProgressNotes: data.coloringPageProgressNotes,
      }),
      data.timezone
    )
  );

  const totalFiles = manifest.files.length;
  let processedFiles = 0;
  let fileToken = totalFiles > 0 ? options.fileToken : undefined;
  const maxArchiveBytes = options.maxArchiveBytes ?? IMPORT_EXPORT_ARCHIVE_MAX_SIZE_BYTES;

  if (totalFiles > 0 && !fileToken) {
    try {
      fileToken = await ArchiveFilesService.getPrivateFileToken();
    } catch (error) {
      captureImportExportException(error, {
        source: 'archive_export',
        operation: 'get_private_file_token',
        archive_schema_version: manifest.schemaVersion,
        status: 'failed',
      });
      throw new Error('Could not request a private file token for archive export', {
        cause: error,
      });
    }
  }

  if (totalFiles > 0 && !fileToken) {
    const error = new Error('Could not request a private file token for archive export');
    captureImportExportException(error, {
      source: 'archive_export',
      operation: 'get_private_file_token',
      archive_schema_version: manifest.schemaVersion,
      status: 'failed',
    });
    throw error;
  }

  const tokenSession = fileToken ? createFileTokenSession(fileToken) : null;

  await mapWithConcurrency(manifest.files, ARCHIVE_EXPORT_FETCH_CONCURRENCY, async entry => {
    const [collectionName, recordId, filename] =
      entry.role === 'coloring-swatch-photo'
        ? [
            Collections.ColoringPageColorReferences,
            entry.recordRef.replace('coloring-color-reference:', ''),
            entry.originalFilename,
          ]
        : entry.role === 'project-cover' || entry.role === 'project-album-photo'
          ? [Collections.Projects, entry.recordRef.replace('project:', ''), entry.originalFilename]
          : entry.role === 'project-progress-note'
            ? [
                Collections.ProgressNotes,
                entry.recordRef.replace('project-note:', ''),
                entry.originalFilename,
              ]
            : entry.role === 'coloring-book-cover'
              ? [
                  Collections.ColoringBooks,
                  entry.recordRef.replace('coloring-book:', ''),
                  entry.originalFilename,
                ]
              : entry.role === 'coloring-page-photo'
                ? [
                    Collections.ColoringPages,
                    entry.recordRef.replace('coloring-page:', ''),
                    entry.originalFilename,
                  ]
                : [
                    Collections.ColoringPageProgressNotes,
                    entry.recordRef.replace('coloring-page-note:', ''),
                    entry.originalFilename,
                  ];

    if (!filename) return;

    const result = await fetchPocketBaseFile(
      {
        collectionName,
        recordId,
        filename,
        entry,
        fileToken: tokenSession ? await tokenSession.current() : undefined,
        refreshFileToken: tokenSession ? () => tokenSession.refresh() : undefined,
      },
      options.fetchImpl
    );

    if (result.blob) {
      addRestorableEntry(zip, entry.path, result.blob);
    }

    if (result.warning) {
      warnings.push(result.warning);
    }

    processedFiles += 1;
    options.onProgress?.(totalFiles === 0 ? 90 : Math.round((processedFiles / totalFiles) * 90));
  });

  manifest.warnings = warnings;
  const manifestJson = JSON.stringify(manifest, null, 2);
  if (new TextEncoder().encode(manifestJson).byteLength > MAX_ARCHIVE_MANIFEST_BYTES) {
    throw new Error('Archive manifest is too large to restore');
  }
  addRestorableEntry(zip, 'manifest.json', manifestJson);
  options.onProgress?.(100);

  const blob = await zip.generateAsync({ type: 'blob' });
  if (blob.size > maxArchiveBytes) {
    throw new Error(
      `Archive is ${blob.size} bytes and exceeds the maximum archive size of ${maxArchiveBytes} bytes`
    );
  }

  return {
    blob,
    manifest,
    warnings,
  };
}

export async function loadArchiveExportSourceData(): Promise<ArchiveExportSourceData> {
  if (!isAuthenticated()) {
    throw new Error('You must be logged in to export an archive');
  }

  const user = getCurrentUser();
  if (!user?.id) {
    throw new Error('You must be logged in to export an archive');
  }

  const verificationError =
    'Could not verify your collections. Sign in with a verified account and retry the full backup.';
  if (!user.verified) throw new Error(verificationError);

  const [
    projects,
    projectProgressNotesResult,
    coloringBooks,
    coloringMediumsResult,
    coloringPageProgressNotes,
    colorReferences,
    colorKeys,
    collections,
    pageTags,
    craftingDays,
  ] = await Promise.all([
    projectsService.getAllForUser(user.id),
    ProgressNotesService.listAllForUser({ userId: user.id }),
    ColoringService.listAllBooks({
      userId: user.id,
      expand: COLORING_BOOK_METADATA_EXPAND,
    }),
    ColoringMediumsService.listColoringMediums(user.id),
    ColoringPageProgressNotesService.listAllForUser({ userId: user.id }),
    ColorReferencesService.list(user.id),
    ArchiveColorKeysService.list(user.id),
    ArchiveCollectionsService.listForExport(user.id).catch(cause => {
      throw new Error(verificationError, { cause });
    }),
    ArchiveCollectionsService.pageTagsForExport(user.id),
    CraftingStreakService.listForExport(user.id),
  ]);

  const coloringPagesByBookId = await ColoringService.listAllPagesByBook(
    user.id,
    coloringBooks.map(book => book.id)
  );

  return {
    timezone: user.timezone,
    projects,
    projectProgressNotes: projectProgressNotesResult,
    coloringBooks,
    coloringPagesByBookId,
    coloringMediums: coloringMediumsResult.items,
    coloringPageProgressNotes,
    colorReferences,
    colorKeys,
    collections,
    pageTags,
    craftingDays,
  };
}

function stableSourceSnapshot(value: unknown): string {
  function normalize(value: unknown): unknown {
    if (Array.isArray(value)) {
      const items = value.map(normalize);
      if (
        items.every(
          item =>
            item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string'
        )
      ) {
        return items.sort((left, right) =>
          String((left as { id: string }).id).localeCompare(String((right as { id: string }).id))
        );
      }
      return items;
    }
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value)
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([key, entry]) => [key, normalize(entry)])
      );
    }
    return value;
  }

  return JSON.stringify(normalize(value));
}

function getArchiveExportFilename(date: Date = new Date()): string {
  return `organized-glitter-export-${toDateOnly(date)}.zip`;
}

export async function exportArchiveZip(options: CreateArchiveZipOptions = {}): Promise<{
  blob: Blob;
  filename: string;
  warnings: ArchiveWarning[];
  archiveSchemaVersion: OrganizedGlitterArchiveManifestV1['schemaVersion'];
}> {
  const sourceUserId = getCurrentUser()?.id;
  let switched = false;
  const unsubscribe = onAuthChange((_token, user) => {
    if (user?.id !== sourceUserId) switched = true;
  });
  try {
    return await exportStableArchive(
      options,
      () => switched || getCurrentUser()?.id !== sourceUserId
    );
  } finally {
    unsubscribe();
  }
}

async function exportStableArchive(
  options: CreateArchiveZipOptions,
  accountChanged: () => boolean
) {
  let data: ArchiveExportSourceData;
  try {
    data = await loadArchiveExportSourceData();
  } catch (error) {
    captureImportExportException(error, {
      source: 'archive_export',
      operation: 'load_export_source',
      status: 'failed',
    });
    throw error;
  }
  if (accountChanged()) throw new Error('The signed-in account changed during archive export.');

  const { blob, manifest, warnings } = await createArchiveZipFromData(data, {
    appVersion: import.meta.env.VITE_APP_VERSION,
    ...options,
    onProgress: progress => options.onProgress?.(Math.min(progress, 99)),
  });

  const currentData = await loadArchiveExportSourceData();
  if (accountChanged() || stableSourceSnapshot(data) !== stableSourceSnapshot(currentData)) {
    throw new Error('Archive source records changed during export. Retry after edits stop.');
  }
  options.onProgress?.(100);

  return {
    blob,
    filename: getArchiveExportFilename(new Date(options.exportedAt ?? Date.now())),
    warnings,
    archiveSchemaVersion: manifest.schemaVersion,
  };
}
