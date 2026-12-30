import { addPageTags } from '@/services/pocketbase/libraryCollections.service';
import { TAG_ARCHIVE_SCHEMA_VERSION } from './archiveManifestJson';
import { createLogger } from '@/utils/logger';
import {
  ArchiveColorKeysService,
  ArchiveRestoreSignInError,
  type ArchiveColorKeysRestoreResult,
} from '@/services/pocketbase/archiveColorKeys.service';
import type { ArchiveColorKey } from './types';
import { Collections } from '@/types/pocketbase.types';
import { requestPocketBaseFile } from './fileFetch';
import { createFileTokenSession, type FileTokenSession } from './fileTokenSession';
import {
  restoreProgressNotes,
  type CreateProgressNote,
  type SavedProgressNote,
} from './restoreProgressNotes';
import {
  ColorReferencesService,
  type ColorReferenceKind,
  type ColorReferenceRestoreResult,
} from '@/services/pocketbase/colorReferences.service';
import { normalizeImageFile } from '@/utils/image/imagePolicy';
import JSZip from 'jszip';
import { collectionsEnabled } from '@/features/collections/flags';
import { ArchiveCollectionsService } from '@/services/pocketbase/archiveCollections.service';
import {
  emptyCollectionImportCounts,
  restoreArchiveCollections,
  type ConfirmCollectionMemberships,
  type RestoreArchiveCollectionsOptions,
} from './restoreArchiveCollections';
import { COLLECTION_ARCHIVE_SCHEMA_VERSION } from './archiveManifestJson';
import {
  CraftingStreakService,
  type CraftingDay,
} from '@/services/pocketbase/craftingStreak.service';

import type { MarkdownString } from '@/types/markdown';
import { getCurrentUser, isAuthenticated } from '@/services/auth';
import { CompaniesService } from '@/services/pocketbase/companies.service';
import { ArtistsService } from '@/services/pocketbase/artists.service';
import { projectsService } from '@/services/pocketbase/projects.service';
import { TagService } from '@/services/pocketbase/tags.service';
import { ProgressNotesService } from '@/services/pocketbase/progressNotes.service';
import {
  ColoringService,
  type ColoringBookDTO,
  type ColoringPageDTO,
} from '@/services/pocketbase/coloring.service';
import { ColoringMediumsService } from '@/services/pocketbase/coloringMediums.service';
import { BookPublishersService } from '@/services/pocketbase/bookPublishers.service';
import { BookIllustratorsService } from '@/services/pocketbase/bookIllustrators.service';
import { ColoringTagService } from '@/services/pocketbase/coloringTags.service';
import { ColoringPageProgressNotesService } from '@/services/pocketbase/coloringPageProgressNotes.service';
import { ArchiveFilesService } from '@/services/pocketbase/archiveFiles.service';
import { TAG_COLOR_PALETTE } from '@/utils/ui/tagColors';
import { isServiceResponseError, type ServiceResponse } from '@/types/shared';
import { resolveTagIds } from '@/utils/tagNames';
import type { Tag, TagFormValues } from '@/types/tag';
import { preparePhotoFileForUpload } from '@/utils/image/preparePhotoFileForUpload';
import {
  findMissingOptionalPhotoWarnings,
  validateArchiveManifest,
} from '@/features/import-export/archive/archiveManifest';
import { COLORING_BOOK_METADATA_EXPAND } from '@/utils/csv/csvExport';
import { assertImportExportZipWithinSizeLimit } from '@/features/import-export/importExportFileLimits';
import type { ColoringMediumRecord } from '@/types/coloringMedium';
import type {
  ArchiveColoringBook,
  ArchiveColoringMedium,
  ArchiveColoringPage,
  ArchiveCollectionMemberRef,
  ArchiveDiamondProject,
  ProgressNoteRestoreRef,
  ArchiveImportResult,
  ArchiveWarning,
  OrganizedGlitterArchiveManifestV1,
} from '@/features/import-export/archive/types';
import { captureImportExportException } from '@/features/import-export/importExportTelemetry';
import {
  assertArchiveCentralDirectoryLimits,
  assertArchiveZipMetadataLimits,
  MAX_ARCHIVE_ENTRY_BYTES,
  MAX_ARCHIVE_EXPANDED_BYTES,
} from '@/features/import-export/archive/archiveImportLimits';
import {
  readBoundedBlob,
  readArchiveManifestJson,
} from '@/features/import-export/archive/archiveZipRead';
import {
  coloringPageMetadataMatches,
  createArchiveImportRecoveryStore,
  deriveArchiveRecordId,
  fingerprintArchiveManifest,
  isPristineGeneratedColoringPage,
  snapshotArchivedColoringPage,
  snapshotCurrentColoringPage,
  type ArchiveImportRecoveryStore,
  type ColoringBookRecoveryCheckpoint,
  type ColoringPageMetadataSnapshot,
} from '@/features/import-export/archive/archiveImportRecovery';
import type { ArchiveV3ImportSession } from '@/features/import-export/archive/v3/import';

const DEFAULT_TAG_COLOR_HEX = TAG_COLOR_PALETTE[0].hex;
const ARCHIVE_PAGE_PHOTO_BATCH_SIZE = 4;
const archiveImportQueues = new Map<string, Promise<unknown>>();
const AMBIGUOUS_PROJECT_MATCH = Symbol('ambiguous-project-match');

class MissingAlbumPhotoError extends Error {}

class ArchiveImportStoppedError extends Error {
  override name = 'ArchiveImportStoppedError';
}

function assertArchiveImportSession(session: ArchiveV3ImportSession): void {
  if (session.signal?.aborted) {
    throw new ArchiveImportStoppedError('Archive import was cancelled');
  }
  if (session.getCurrentUserId() !== session.userId) {
    throw new ArchiveImportStoppedError(
      'The signed-in account changed during archive import. Import was stopped.'
    );
  }
}

function captureRecoverableImportError(
  error: unknown,
  properties: Parameters<typeof captureImportExportException>[1]
): void {
  if (error instanceof ArchiveImportStoppedError) throw error;
  captureImportExportException(error, properties);
}

export function withArchiveImportLock<T>(
  name: string,
  work: () => Promise<T>,
  lockManager: LockManager | null = typeof navigator !== 'undefined' ? navigator.locks : null
): Promise<T> {
  if (lockManager) {
    return lockManager.request(name, work);
  }

  const prior = archiveImportQueues.get(name) ?? Promise.resolve();
  const queued = prior
    .catch(() => undefined)
    .then(work)
    .finally(() => {
      if (archiveImportQueues.get(name) === queued) archiveImportQueues.delete(name);
    });
  archiveImportQueues.set(name, queued);
  return queued;
}

export class PartialColorReferenceRestoreError extends Error {
  readonly addedPhotoCount: number;
  readonly referenceId: string;

  constructor(
    message: string,
    options: { addedPhotoCount: number; referenceId: string; cause?: unknown }
  ) {
    super(message, { cause: options.cause });
    this.name = 'PartialColorReferenceRestoreError';
    this.addedPhotoCount = options.addedPhotoCount;
    this.referenceId = options.referenceId;
  }
}

export async function restoreArchivedColorReference(
  pageId: string,
  userId: string,
  notes: string,
  photoPaths: string[],
  loadPhoto: (path: string) => Promise<File>,
  restoreKey: string,
  kind: ColorReferenceKind,
  assertSession: () => void = () => {}
): Promise<ColorReferenceRestoreResult> {
  let referenceId = '';
  let addedPhotoCount = 0;
  try {
    for (let offset = 0; offset < Math.max(photoPaths.length, 1); offset++) {
      const path = photoPaths[offset];
      const files = path ? [await loadPhoto(path)] : [];
      assertSession();
      const restored = await ColorReferencesService.restore(
        pageId,
        userId,
        { action: 'restore', notes, files, restoreKey, restoreOffset: offset },
        kind
      );
      referenceId = restored.referenceId;
      addedPhotoCount += restored.addedPhotoCount;
    }
    return { referenceId, addedPhotoCount };
  } catch (error) {
    if (error instanceof ArchiveImportStoppedError) throw error;
    throw new PartialColorReferenceRestoreError(
      error instanceof Error ? error.message : 'Color reference restore failed',
      { addedPhotoCount, referenceId, cause: error }
    );
  }
}

function applyColorReferenceRestoreProgress(
  result: ArchiveImportResult,
  referenceRef: NonNullable<ArchiveColoringPage['colorReference']>['ref'],
  restored: { referenceId: string; addedPhotoCount: number }
) {
  if (restored.referenceId) {
    result.refMap[referenceRef] = restored.referenceId;
  }
  result.importedPhotoCount += restored.addedPhotoCount;
}

const logger = createLogger('ArchiveImport');

export interface ArchiveBundle {
  zip: JSZip;
  manifest: OrganizedGlitterArchiveManifestV1;
  warnings: ArchiveWarning[];
  archiveFingerprint?: string;
}

export interface ArchiveImportAdapter {
  restoreCraftingDay?(mark: CraftingDay): Promise<void>;
  restoreColorKeys?(
    pageId: string,
    pageRef: string,
    keys: ArchiveColorKey[],
    archiveFingerprint: string
  ): Promise<ArchiveColorKeysRestoreResult>;
  restoreColorReference?(
    pageId: string,
    notes: string,
    photoPaths: string[],
    loadPhoto: (path: string) => Promise<File>,
    restoreKey: string,
    kind: ColorReferenceKind
  ): Promise<ColorReferenceRestoreResult>;
  listExistingProjects(): Promise<Array<{ id: string; title: string; sourceUrl?: string }>>;
  createDiamondProject(
    project: ArchiveDiamondProject,
    coverFile?: File,
    archiveProjectId?: string,
    albumFiles?: File[]
  ): Promise<{ id: string }>;
  addDiamondTags(projectId: string, tagNames: string[]): Promise<void>;
  getArchiveProgressNoteId?(ref: ProgressNoteRestoreRef): Promise<string>;
  getProjectForNote?(noteId: string): Promise<string>;
  listDiamondProgressNotes(projectId: string): Promise<SavedProgressNote[]>;
  createDiamondProgressNote: CreateProgressNote;
  listExistingColoringBooks(): Promise<
    Array<{ id: string; title: string; publisher?: string; illustrator?: string; tags?: string[] }>
  >;
  createColoringBook?(book: ArchiveColoringBook, coverFile?: File): Promise<ColoringBookDTO>;
  getArchiveColoringBookId?(
    archiveFingerprint: string,
    archiveBookRef: ArchiveColoringBook['ref']
  ): Promise<string>;
  restoreArchiveColoringBook?(
    book: ArchiveColoringBook,
    archiveFingerprint: string,
    coverFile: File | undefined,
    options: { allowCreate: boolean }
  ): Promise<{
    bookId: string;
    created: boolean;
    pages: ColoringPageDTO[];
  }>;
  addColoringPageTags?(pageId: string, names: string[]): Promise<void>;
  addColoringBookTags(bookId: string, tagNames: string[]): Promise<void>;
  listColoringMediums(): Promise<ColoringMediumRecord[]>;
  createColoringMedium(medium: ArchiveColoringMedium): Promise<ColoringMediumRecord>;
  listColoringPages(bookId: string): Promise<ColoringPageDTO[]>;
  restoreColoringPageMetadata(input: {
    pageId: string;
    baseline: ColoringPageMetadataSnapshot;
    intended: ColoringPageMetadataSnapshot;
  }): Promise<void>;
  reconcileColoringBookMetrics?(bookId: string): Promise<void>;
  appendColoringPagePhotos(pageId: string, photoFiles: File[]): Promise<ColoringPageDTO>;
  listColoringPageProgressNotes(pageId: string): Promise<SavedProgressNote[]>;
  createColoringPageProgressNote: CreateProgressNote;
}

function appendIfPresent(formData: FormData, key: string, value: unknown): void {
  if (value === undefined || value === null || value === '') return;
  formData.append(key, String(value));
}

interface ProjectTaxonomyService {
  findByName(name: string): Promise<{ id: string } | null>;
  create(data: { name: string }): Promise<{ id: string }>;
}

async function resolveProjectTaxonomyId(
  service: ProjectTaxonomyService,
  name: string | undefined,
  assertSession: () => void
): Promise<string | undefined> {
  if (!name?.trim()) return undefined;
  const existing = await service.findByName(name);
  if (existing) return existing.id;
  assertSession();
  return (await service.create({ name })).id;
}

async function createDiamondProjectRecord(
  project: ArchiveDiamondProject,
  coverFile: File | undefined,
  archiveProjectId: string | undefined,
  albumFiles: File[],
  assertSession: () => void
): Promise<{ id: string }> {
  const [companyId, artistId] = await Promise.all([
    resolveProjectTaxonomyId(CompaniesService, project.company, assertSession),
    resolveProjectTaxonomyId(ArtistsService, project.artist, assertSession),
  ]);

  const formData = new FormData();
  appendIfPresent(formData, 'id', archiveProjectId);
  appendIfPresent(formData, 'title', project.title);
  appendIfPresent(formData, 'status', project.status);
  appendIfPresent(formData, 'kitCategory', project.kitCategory ?? 'full');
  appendIfPresent(formData, 'drillShape', project.drillShape);
  appendIfPresent(formData, 'width', project.width);
  appendIfPresent(formData, 'height', project.height);
  appendIfPresent(formData, 'totalDiamonds', project.totalDiamonds);
  appendIfPresent(formData, 'colorCount', project.colorCount);
  appendIfPresent(formData, 'datePurchased', project.datePurchased);
  appendIfPresent(formData, 'dateReceived', project.dateReceived);
  appendIfPresent(formData, 'dateStarted', project.dateStarted);
  appendIfPresent(formData, 'dateCompleted', project.dateCompleted);
  appendIfPresent(formData, 'generalNotes', project.generalNotes);
  appendIfPresent(formData, 'sourceUrl', project.sourceUrl);
  appendIfPresent(formData, 'company', companyId);
  appendIfPresent(formData, 'artist', artistId);
  if (coverFile) formData.append('image', coverFile);
  albumFiles.forEach(file => formData.append('album', file));

  assertSession();
  const restored = await ArchiveFilesService.restoreDiamondProject(formData);
  if (restored.status !== project.status) {
    throw new Error('Archive diamond project status changed during restore.');
  }
  return restored;
}

interface TagResolver {
  listTags: () => Promise<ServiceResponse<Tag[]>>;
  createTag: (tagData: TagFormValues) => Promise<ServiceResponse<Tag>>;
}

function getOrCreateTagIds(
  tagNames: string[],
  resolver: TagResolver,
  assertSession: () => void
): Promise<string[]> {
  return resolveTagIds(
    tagNames,
    resolver.listTags,
    ({ name }) => resolver.createTag({ name, color: DEFAULT_TAG_COLOR_HEX }),
    assertSession
  );
}

function getOrCreateDiamondTagIds(
  tagNames: string[],
  assertSession: () => void
): Promise<string[]> {
  return getOrCreateTagIds(
    tagNames,
    {
      listTags: () => TagService.getUserTags(),
      createTag: tagData => TagService.createTag(tagData),
    },
    assertSession
  );
}

export function getOrCreateColoringTagIds(
  tagNames: string[],
  assertSession: () => void
): Promise<string[]> {
  return getOrCreateTagIds(
    tagNames,
    {
      listTags: () => ColoringTagService.listColoringTags(),
      createTag: tagData => ColoringTagService.createColoringTag(tagData),
    },
    assertSession
  );
}

interface BookTaxonomyService {
  createIfNotExists(data: { name: string }, expectedUserId: string): Promise<{ id: string }>;
}

async function resolveBookTaxonomyId(
  service: BookTaxonomyService,
  name: string | undefined,
  userId: string,
  assertSession: () => void
): Promise<string | undefined> {
  if (!name?.trim()) return undefined;
  try {
    return (await service.createIfNotExists({ name }, userId)).id;
  } catch (error) {
    assertSession();
    throw error;
  }
}

function appendArchiveColoringBookIdentityFields(
  formData: FormData,
  book: ArchiveColoringBook,
  archiveFingerprint: string
): void {
  appendIfPresent(formData, 'archiveFingerprint', archiveFingerprint);
  appendIfPresent(formData, 'archiveBookRef', book.ref);
  appendIfPresent(formData, 'title', book.title);
  appendIfPresent(formData, 'totalPages', book.totalPages);
}

function appendArchiveColoringBookCreationFields(
  formData: FormData,
  book: ArchiveColoringBook,
  publisher?: string,
  illustrator?: string
): void {
  appendIfPresent(formData, 'publisher', publisher);
  appendIfPresent(formData, 'illustrator', illustrator);
  appendIfPresent(formData, 'series', book.series);
  appendIfPresent(formData, 'theme', book.theme);
  appendIfPresent(formData, 'isbn', book.isbn);
  appendIfPresent(formData, 'publicationYear', book.publicationYear);
  appendIfPresent(formData, 'edition', book.edition);
  appendIfPresent(formData, 'language', book.language);
  appendIfPresent(formData, 'sourceUrl', book.sourceUrl);
  appendIfPresent(formData, 'datePurchased', book.datePurchased);
  appendIfPresent(formData, 'dateReceived', book.dateReceived);
  appendIfPresent(formData, 'dateStarted', book.dateStarted);
  appendIfPresent(formData, 'dateCompleted', book.dateCompleted);
  appendIfPresent(formData, 'bookFormat', book.bookFormat);
  appendIfPresent(formData, 'notes', book.notes);
  appendIfPresent(formData, 'isMystery', book.isMystery);
  appendIfPresent(formData, 'status', book.status);
  appendIfPresent(formData, 'completedPages', book.completedPages);
  appendIfPresent(formData, 'completionPercentage', book.completionPercentage);
  appendIfPresent(formData, 'lastActivityAt', book.lastActivityAt);
}

async function restoreArchiveColoringBookRecord(
  book: ArchiveColoringBook,
  archiveFingerprint: string,
  coverFile: File | undefined,
  options: { allowCreate: boolean },
  userId: string,
  assertSession: () => void
): Promise<{ bookId: string; created: boolean; pages: ColoringPageDTO[] }> {
  const [publisher, illustrator] = await Promise.all([
    resolveBookTaxonomyId(BookPublishersService, book.publisher, userId, assertSession),
    resolveBookTaxonomyId(BookIllustratorsService, book.illustrator, userId, assertSession),
  ]);
  let bookId = '';
  let created = false;
  const pages: ColoringPageDTO[] = [];

  for (let firstPage = 1; firstPage <= book.totalPages; firstPage += 100) {
    const formData = new FormData();
    appendArchiveColoringBookIdentityFields(formData, book, archiveFingerprint);
    if (firstPage === 1) {
      appendArchiveColoringBookCreationFields(formData, book, publisher, illustrator);
    }
    appendIfPresent(formData, 'firstPage', firstPage);
    appendIfPresent(formData, 'pageCount', Math.min(100, book.totalPages - firstPage + 1));
    appendIfPresent(formData, 'allowCreate', options.allowCreate && firstPage === 1);
    if (firstPage === 1 && coverFile) formData.append('cover_image', coverFile);

    assertSession();
    const batch = await ArchiveFilesService.restoreColoringBookBatch(formData);
    if (bookId && bookId !== batch.bookId) {
      throw new Error('Archive coloring book restore returned inconsistent record IDs.');
    }
    bookId = batch.bookId;
    created ||= batch.created;
    pages.push(...batch.pages);
  }

  return { bookId, created, pages };
}

function createDefaultArchiveImportAdapter(
  userId: string,
  archiveFingerprint: string,
  assertSession: () => void
): ArchiveImportAdapter {
  let tokens: FileTokenSession | undefined;
  async function loadImage(collectionName: string, recordId: string, filename: string) {
    assertSession();
    tokens ??= createFileTokenSession(await ArchiveFilesService.getPrivateFileToken());
    const response = await requestPocketBaseFile({
      collectionName,
      recordId,
      filename,
      fileToken: await tokens.current(),
      refreshFileToken: tokens.refresh,
    });
    assertSession();
    if (!response.ok)
      throw new Error('Could not compare a saved progress photo. Retry the import.');
    return response.blob();
  }

  function savedNote(
    collection: Collections,
    note: { id: string; content: string; date: string; imageFilename?: string }
  ): SavedProgressNote {
    const { id, content, date, imageFilename } = note;
    return {
      id,
      content,
      date,
      loadImage: imageFilename ? () => loadImage(collection, id, imageFilename) : undefined,
    };
  }

  return {
    restoreCraftingDay(mark) {
      assertSession();
      return CraftingStreakService.restoreDay(userId, mark);
    },
    getArchiveProgressNoteId: ref => deriveArchiveRecordId(userId, archiveFingerprint, ref),
    getProjectForNote(noteId) {
      assertSession();
      return ProgressNotesService.getProjectForNote(userId, noteId);
    },
    async listExistingProjects() {
      return (await projectsService.getAllForUser(userId)).map(project => ({
        id: project.id,
        title: project.title,
        sourceUrl: project.sourceUrl,
      }));
    },
    createDiamondProject(project, coverFile, archiveProjectId, albumFiles = []) {
      return createDiamondProjectRecord(
        project,
        coverFile,
        archiveProjectId,
        albumFiles,
        assertSession
      );
    },
    async addDiamondTags(projectId, tagNames) {
      const tagIds = await getOrCreateDiamondTagIds(tagNames, assertSession);
      assertSession();
      await Promise.all(
        tagIds.map(async tagId => {
          const response = await TagService.addTagToProject(projectId, tagId, undefined, true);
          if (isServiceResponseError(response)) throw response.error;
        })
      );
    },
    async listDiamondProgressNotes(projectId) {
      assertSession();
      const notes = await ProgressNotesService.listByProject(projectId);
      return notes.map(note => savedNote(Collections.ProgressNotes, note));
    },
    async createDiamondProgressNote(projectId, note, imageFile) {
      assertSession();
      return ProgressNotesService.create({
        archiveId: note.archiveId,
        project: projectId,
        content: note.content as MarkdownString,
        date: note.date,
        imageFile,
      });
    },
    async listExistingColoringBooks() {
      const books = await ColoringService.listAllBooks({
        userId,
        expand: COLORING_BOOK_METADATA_EXPAND,
      });
      return books.map(book => ({
        id: book.id,
        title: book.title,
        publisher: book.publisherName,
        illustrator: book.illustratorName,
        tags: book.tags?.map(tag => tag.name) ?? [],
      }));
    },
    getArchiveColoringBookId(archiveFingerprint, archiveBookRef) {
      return deriveArchiveRecordId(userId, archiveFingerprint, archiveBookRef);
    },
    restoreArchiveColoringBook(book, archiveFingerprint, coverFile, options) {
      return restoreArchiveColoringBookRecord(
        book,
        archiveFingerprint,
        coverFile,
        options,
        userId,
        assertSession
      );
    },
    async addColoringPageTags(pageId, names) {
      const ids = await getOrCreateColoringTagIds(names, assertSession);
      assertSession();
      for (let start = 0; start < ids.length; start += 2000) {
        assertSession();
        await addPageTags(userId, [pageId], ids.slice(start, start + 2000), true);
      }
    },
    async addColoringBookTags(bookId, tagNames) {
      const tagIds = await getOrCreateColoringTagIds(tagNames, assertSession);
      assertSession();
      const response = await ColoringTagService.syncBookTags(bookId, tagIds);
      if (isServiceResponseError(response)) throw response.error;
    },
    async listColoringMediums() {
      return (await ColoringMediumsService.listColoringMediums(userId)).items;
    },
    createColoringMedium(medium) {
      assertSession();
      return ColoringMediumsService.createColoringMedium({
        name: medium.name,
        type: medium.type,
        brand: medium.brand ?? '',
        colorCount: String(medium.colorCount ?? 0),
        notes: medium.notes ?? '',
      });
    },
    async listColoringPages(bookId) {
      return ColoringService.listAllPages({ bookId });
    },
    restoreColoringPageMetadata(input) {
      assertSession();
      return ArchiveFilesService.restoreColoringPageMetadata(input);
    },
    reconcileColoringBookMetrics(bookId) {
      assertSession();
      return ArchiveFilesService.reconcileColoringBookMetrics(bookId);
    },
    restoreColorKeys(pageId, pageRef, keys, archiveFingerprint) {
      assertSession();
      return ArchiveColorKeysService.restore(pageId, userId, pageRef, keys, archiveFingerprint);
    },
    async restoreColorReference(pageId, notes, photoPaths, loadPhoto, restoreKey, kind) {
      return restoreArchivedColorReference(
        pageId,
        userId,
        notes,
        photoPaths,
        loadPhoto,
        restoreKey,
        kind,
        assertSession
      );
    },
    appendColoringPagePhotos(pageId, photoFiles) {
      assertSession();
      return ColoringService.updatePage(pageId, {
        'photos+': photoFiles,
      });
    },
    async listColoringPageProgressNotes(pageId) {
      assertSession();
      const notes = await ColoringPageProgressNotesService.listByPage(pageId);
      return notes.map(note => savedNote(Collections.ColoringPageProgressNotes, note));
    },
    async createColoringPageProgressNote(pageId, note, imageFile) {
      assertSession();
      return ColoringPageProgressNotesService.create({
        archiveId: note.archiveId,
        page: pageId,
        content: note.content as MarkdownString,
        date: note.date,
        imageFile,
      });
    },
  };
}

function duplicateProjectKey(project: { title: string; sourceUrl?: string }): string {
  return JSON.stringify([
    project.title.normalize('NFC').trim().toLowerCase(),
    project.sourceUrl?.normalize('NFC').trim().toLowerCase() ?? '',
  ]);
}

function createArchiveProjectId(): string {
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';
  const bytes = crypto.getRandomValues(new Uint8Array(15));
  return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('');
}

function duplicateBookKey(book: {
  title: string;
  publisher?: string;
  illustrator?: string;
}): string {
  return JSON.stringify([
    book.title.trim().toLowerCase(),
    book.publisher?.trim().toLowerCase() ?? '',
    book.illustrator?.trim().toLowerCase() ?? '',
  ]);
}

function coloringMediumKey(medium: { name: string }): string {
  return medium.name.trim().toLowerCase();
}

function isArchiveMetadataConflict(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { status?: unknown; response?: { status?: unknown } };
  return candidate.status === 409 || candidate.response?.status === 409;
}

async function resolveArchiveColoringMediums(
  archiveMediums: ArchiveColoringMedium[],
  adapter: ArchiveImportAdapter,
  warnings: ArchiveWarning[],
  refMap: ArchiveImportResult['refMap'],
  archiveSchemaVersion: OrganizedGlitterArchiveManifestV1['schemaVersion']
): Promise<Map<ArchiveColoringMedium['ref'], string>> {
  const existingMediums = await adapter.listColoringMediums();
  const existingByName = new Map(
    existingMediums.map(medium => [coloringMediumKey(medium), medium])
  );
  const mappedIds = new Map<ArchiveColoringMedium['ref'], string>();

  for (const medium of archiveMediums) {
    try {
      const existing = existingByName.get(coloringMediumKey(medium));
      const currentMedium = existing ?? (await adapter.createColoringMedium(medium));
      existingByName.set(coloringMediumKey(currentMedium), currentMedium);
      mappedIds.set(medium.ref, currentMedium.id);
      refMap[medium.ref] = currentMedium.id;
    } catch (error) {
      captureRecoverableImportError(error, {
        source: 'archive_import',
        operation: 'map_coloring_medium',
        archive_schema_version: archiveSchemaVersion,
        status: 'partial',
        warning_count: warnings.length + 1,
      });
      warnings.push({
        code: 'coloring-medium-map-failed',
        message:
          error instanceof Error
            ? `Could not map coloring medium "${medium.name}": ${error.message}`
            : `Could not map coloring medium "${medium.name}"`,
        recordRef: medium.ref,
      });
    }
  }

  return mappedIds;
}

function getMappedPageMediumIds(
  page: ArchiveColoringPage,
  mediumIdsByRef: Map<ArchiveColoringMedium['ref'], string>,
  warnings: ArchiveWarning[]
): string[] {
  const mediumRefs = page.mediumRefs ?? [];

  if (mediumRefs.length > 0) {
    return mediumRefs.flatMap(ref => {
      const mediumId = mediumIdsByRef.get(ref);
      if (mediumId) return [mediumId];
      warnings.push({
        code: 'missing-coloring-medium',
        message: `Could not map coloring medium ${ref} for page ${page.pageNumber}`,
        recordRef: page.ref,
      });
      return [];
    });
  }

  if (page.mediumIds?.length) {
    warnings.push({
      code: 'legacy-coloring-medium-ids',
      message: `Archive page ${page.pageNumber} contains legacy coloring medium IDs that cannot be restored safely`,
      recordRef: page.ref,
    });
  }

  return [];
}

async function readPhotoFile(
  zip: JSZip,
  path: string | undefined,
  warnings: ArchiveWarning[],
  extractionBudget: { expandedBytes: number }
): Promise<File | undefined> {
  if (!path) return undefined;
  const entry = zip.file(path);
  if (!entry) {
    warnings.push({
      code: 'missing-photo-file',
      message: `Archive photo is missing: ${path}`,
      path,
    });
    return undefined;
  }

  const blob = await readBoundedBlob(
    entry,
    MAX_ARCHIVE_ENTRY_BYTES,
    extractionBudget,
    MAX_ARCHIVE_EXPANDED_BYTES
  );
  const name = path.split('/').pop() ?? 'imported-photo.jpg';
  return new File([blob], name, { type: blob.type });
}

async function loadPhotoFile(...args: Parameters<typeof readPhotoFile>): Promise<File | undefined> {
  const file = await readPhotoFile(...args);
  return file && preparePhotoFileForUpload(file);
}

export async function readOrganizedGlitterArchive(file: File): Promise<ArchiveBundle> {
  try {
    assertImportExportZipWithinSizeLimit(file);
    await assertArchiveCentralDirectoryLimits(file);
    const zip = await JSZip.loadAsync(file);
    assertArchiveZipMetadataLimits(zip);
    const { text: manifestJson, manifest: parsed } = await readArchiveManifestJson(zip);
    const manifest = validateArchiveManifest(parsed);
    const availablePaths = new Set(Object.keys(zip.files).filter(path => !zip.files[path].dir));
    const warnings = findMissingOptionalPhotoWarnings(manifest, availablePaths);

    return {
      zip,
      manifest,
      warnings,
      archiveFingerprint: await fingerprintArchiveManifest(manifestJson),
    };
  } catch (error) {
    captureImportExportException(error, {
      source: 'archive_import',
      operation: 'read_archive_manifest',
      status: 'failed',
    });
    throw error;
  }
}

export async function importArchiveBundle(
  bundle: ArchiveBundle,
  adapter: ArchiveImportAdapter,
  recoveryStore?: ArchiveImportRecoveryStore,
  collectionRestore?: RestoreArchiveCollectionsOptions
): Promise<ArchiveImportResult> {
  if (bundle.manifest.schemaVersion >= COLLECTION_ARCHIVE_SCHEMA_VERSION)
    validateArchiveManifest(bundle.manifest);
  if (bundle.manifest.craftingDays && !adapter.restoreCraftingDay)
    throw new Error('Crafting day restore is unavailable.');
  if (bundle.manifest.collections) {
    if (!collectionRestore || !recoveryStore) {
      throw new Error('Version 6 backups require collection restore support.');
    }
  }
  const memberRefs = new Set([
    ...(bundle.manifest.collections?.flatMap(item => item.memberRefs) ?? []),
    ...(bundle.manifest.craftingDays?.flatMap(item => item.memberRefs) ?? []),
  ]);
  const confirmedMembers = new Set<ArchiveCollectionMemberRef>();
  const extractionBudget = { expandedBytes: 0 };
  const warnings = [...bundle.warnings];
  const journal = {
    restoreId: adapter.getArchiveProgressNoteId,
    hasPhoto: (path: string) => Boolean(bundle.zip.file(path)),
    loadOriginal: (path: string) => readPhotoFile(bundle.zip, path, warnings, extractionBudget),
  };
  const result: ArchiveImportResult = {
    success: true,
    createdProjectCount: 0,
    createdColoringBookCount: 0,
    createdProgressNoteCount: 0,
    importedPhotoCount: 0,
    skippedRecordCount: 0,
    skippedPagePhotoCount: 0,
    deferredPagePhotoCount: 0,
    matchedExistingRecordCount: 0,
    archiveSchemaVersion: bundle.manifest.schemaVersion,
    refMap: {},
    warnings,
    errors: [],
  };

  const listedExistingProjects = await adapter.listExistingProjects();
  const existingProjectsById = new Map(
    listedExistingProjects.map(project => [project.id, project])
  );
  const existingProjects = new Map<
    string,
    Awaited<ReturnType<typeof adapter.listExistingProjects>>
  >();
  for (const existingProject of listedExistingProjects) {
    const key = duplicateProjectKey(existingProject);
    const bucket = existingProjects.get(key);
    if (bucket) bucket.push(existingProject);
    else existingProjects.set(key, [existingProject]);
  }
  const projectCheckpoints = new Map(
    bundle.manifest.diamondProjects.flatMap(project => {
      const checkpoint = recoveryStore?.getProject(project.ref);
      return checkpoint ? [[project.ref, checkpoint] as const] : [];
    })
  );
  const reservedArchiveProjectIds = new Set(
    Array.from(projectCheckpoints.values(), checkpoint => checkpoint.projectId)
  );
  const claimedExistingProjectIds = new Set<string>();
  const naturalProjectMatches = new Map<
    string,
    (typeof listedExistingProjects)[number] | typeof AMBIGUOUS_PROJECT_MATCH
  >();
  for (const [key, candidates] of existingProjects) {
    const eligibleCandidates = candidates.filter(
      candidate => !reservedArchiveProjectIds.has(candidate.id)
    );
    if (eligibleCandidates.length === 1) naturalProjectMatches.set(key, eligibleCandidates[0]);
    if (eligibleCandidates.length > 1) naturalProjectMatches.set(key, AMBIGUOUS_PROJECT_MATCH);
  }
  const existingBooksById = new Map<
    string,
    Awaited<ReturnType<typeof adapter.listExistingColoringBooks>>[number]
  >();
  const existingBooks = new Map<
    string,
    Awaited<ReturnType<typeof adapter.listExistingColoringBooks>>
  >();
  for (const existingBook of await adapter.listExistingColoringBooks()) {
    existingBooksById.set(existingBook.id, existingBook);
    const key = duplicateBookKey(existingBook);
    existingBooks.set(key, [...(existingBooks.get(key) ?? []), existingBook]);
  }
  const coloringMediumIdsByRef = await resolveArchiveColoringMediums(
    bundle.manifest.coloringMediums,
    adapter,
    warnings,
    result.refMap,
    result.archiveSchemaVersion
  );

  for (const project of bundle.manifest.diamondProjects) {
    try {
      const projectKey = duplicateProjectKey(project);
      let checkpoint = projectCheckpoints.get(project.ref);
      const archiveIdentityMatch = checkpoint
        ? existingProjectsById.get(checkpoint.projectId)
        : undefined;
      if (archiveIdentityMatch && duplicateProjectKey(archiveIdentityMatch) !== projectKey) {
        throw new Error(
          `Archive identity ${project.ref} for "${project.title}" conflicts with an existing diamond project. The records were not merged.`
        );
      }
      if (checkpoint?.creationConfirmed && !archiveIdentityMatch) {
        throw new Error(
          `Archive recovery target for ${project.ref} ("${project.title}") no longer exists. The record was not merged with another project.`
        );
      }

      const possibleNaturalMatch = checkpoint ? undefined : naturalProjectMatches.get(projectKey);
      if (possibleNaturalMatch === AMBIGUOUS_PROJECT_MATCH) {
        throw new Error(
          `Archive project ${project.ref} ("${project.title}") matches multiple existing diamond projects. None were merged.`
        );
      }
      const naturalKeyMatch =
        possibleNaturalMatch && !claimedExistingProjectIds.has(possibleNaturalMatch.id)
          ? possibleNaturalMatch
          : undefined;
      if (!checkpoint && naturalKeyMatch) {
        checkpoint = {
          projectId: naturalKeyMatch.id,
          isArchiveCreated: false,
          creationConfirmed: true,
          tagsRestored: true,
        };
        projectCheckpoints.set(project.ref, checkpoint);
        recoveryStore?.saveProject(project.ref, checkpoint);
      }
      if (!checkpoint) {
        checkpoint = {
          projectId: recoveryStore ? createArchiveProjectId() : '',
          isArchiveCreated: true,
          creationConfirmed: false,
          tagsRestored: false,
        };
        projectCheckpoints.set(project.ref, checkpoint);
        recoveryStore?.saveProject(project.ref, checkpoint);
      }

      const existingProject = archiveIdentityMatch ?? naturalKeyMatch;
      if (existingProject) {
        if (claimedExistingProjectIds.has(existingProject.id)) {
          throw new Error(
            `Archive project ${project.ref} ("${project.title}") conflicts with another archived project mapping. The records were not merged.`
          );
        }
        claimedExistingProjectIds.add(existingProject.id);
      }
      let created: { id: string } | undefined = existingProject;
      let createdPhotoCount = 0;
      if (!created) {
        const coverFile = await loadPhotoFile(
          bundle.zip,
          project.coverPhotoPath,
          warnings,
          extractionBudget
        );
        const albumFiles: File[] = [];
        for (const path of project.albumPhotoPaths ?? []) {
          const file = await loadPhotoFile(bundle.zip, path, warnings, extractionBudget);
          if (!file) {
            throw new MissingAlbumPhotoError(
              `Album photo is missing from this archive: ${path}. Repair the archive and retry this project.`
            );
          }
          albumFiles.push(file);
        }
        created = await adapter.createDiamondProject(
          project,
          coverFile,
          checkpoint.projectId || undefined,
          albumFiles
        );
        createdPhotoCount = (coverFile ? 1 : 0) + albumFiles.length;
      }
      if (checkpoint.projectId && created.id !== checkpoint.projectId) {
        throw new Error(`Archive project ${project.ref} was created with an unexpected identity.`);
      }
      const wasCreated = !existingProject;
      if (
        checkpoint.isArchiveCreated &&
        (!checkpoint.creationConfirmed || !checkpoint.projectId) &&
        (wasCreated || archiveIdentityMatch)
      ) {
        checkpoint = { ...checkpoint, projectId: created.id, creationConfirmed: true };
        projectCheckpoints.set(project.ref, checkpoint);
        recoveryStore?.saveProject(project.ref, checkpoint);
      }

      result.refMap[project.ref] = created.id;
      if (memberRefs.has(project.ref)) confirmedMembers.add(project.ref);
      if (wasCreated) {
        result.createdProjectCount += 1;
        result.importedPhotoCount += createdPhotoCount;
      } else {
        result.matchedExistingRecordCount += 1;
      }

      if (checkpoint.isArchiveCreated && !checkpoint.tagsRestored) {
        if (project.tags.length > 0) {
          await adapter.addDiamondTags(created.id, project.tags);
        }
        checkpoint = { ...checkpoint, tagsRestored: true };
        projectCheckpoints.set(project.ref, checkpoint);
        recoveryStore?.saveProject(project.ref, checkpoint);
      }

      if (project.progressNotes.length > 0) {
        const parentId = created.id;
        await restoreProgressNotes({
          notes: project.progressNotes,
          projectId: parentId,
          getProjectForNote: adapter.getProjectForNote,
          listExisting: () => adapter.listDiamondProgressNotes(parentId),
          ...journal,
          create: (note, image) => adapter.createDiamondProgressNote(parentId, note, image),
          result,
        });
      }
    } catch (error) {
      captureRecoverableImportError(error, {
        source: 'archive_import',
        operation:
          error instanceof MissingAlbumPhotoError
            ? 'restore_project_album_photo'
            : 'import_diamond_project',
        archive_schema_version: result.archiveSchemaVersion,
        status: 'partial',
        failed_count: result.errors.length + 1,
        warning_count: warnings.length,
      });
      result.errors.push(
        error instanceof Error ? error.message : `Could not import ${project.title}`
      );
    }
  }

  const fingerprint =
    bundle.archiveFingerprint ??
    (await fingerprintArchiveManifest(JSON.stringify(bundle.manifest)));
  let restoreStopped = false;
  for (const book of bundle.manifest.coloringBooks) {
    if (restoreStopped) break;
    const errorCountBeforeBook = result.errors.length;
    try {
      const archiveBookId =
        bundle.archiveFingerprint && adapter.getArchiveColoringBookId
          ? await adapter.getArchiveColoringBookId(bundle.archiveFingerprint, book.ref)
          : undefined;
      const naturalKeyMatches = existingBooks.get(duplicateBookKey(book)) ?? [];
      const duplicateBook =
        (archiveBookId ? existingBooksById.get(archiveBookId) : undefined) ??
        naturalKeyMatches.at(-1);
      let recoveryCheckpoint = recoveryStore?.getBook(book.ref);
      if (
        recoveryCheckpoint?.bookId &&
        archiveBookId &&
        recoveryCheckpoint.bookId !== archiveBookId
      ) {
        throw new Error('Archive recovery checkpoint does not match the archive book identity.');
      }
      const shouldUseArchiveRestore = Boolean(
        bundle.archiveFingerprint &&
        adapter.restoreArchiveColoringBook &&
        (recoveryCheckpoint || !duplicateBook || duplicateBook.id === archiveBookId)
      );
      const existingBook =
        duplicateBook && (!shouldUseArchiveRestore || duplicateBook.id === archiveBookId)
          ? duplicateBook
          : undefined;
      const coverFile =
        shouldUseArchiveRestore || !existingBook
          ? await loadPhotoFile(bundle.zip, book.coverPhotoPath, warnings, extractionBudget)
          : undefined;
      if (!existingBook && recoveryStore && !recoveryCheckpoint) {
        recoveryCheckpoint = { bookId: '', pages: {} };
        recoveryStore.saveBook(book.ref, recoveryCheckpoint);
      }

      const archiveRestore = shouldUseArchiveRestore
        ? await adapter.restoreArchiveColoringBook!(book, bundle.archiveFingerprint!, coverFile, {
            allowCreate:
              recoveryCheckpoint?.bookId === '' || (!recoveryCheckpoint && !duplicateBook),
          })
        : undefined;
      const createdBook = archiveRestore
        ? { id: archiveRestore.bookId, title: book.title }
        : existingBook
          ? existingBook
          : await adapter.createColoringBook!(book, coverFile);
      const wasCreated = archiveRestore ? archiveRestore.created : !existingBook;

      if (recoveryStore && recoveryCheckpoint?.bookId === '' && !existingBook) {
        recoveryCheckpoint = { ...recoveryCheckpoint, bookId: createdBook.id };
        recoveryStore.saveBook(book.ref, recoveryCheckpoint);
      }

      result.refMap[book.ref] = createdBook.id;
      if (wasCreated) {
        result.createdColoringBookCount += 1;
        if (coverFile) result.importedPhotoCount += 1;
        const indexedBook = {
          id: createdBook.id,
          title: createdBook.title,
          publisher: book.publisher,
          illustrator: book.illustrator,
          tags: book.tags,
        };
        existingBooksById.set(createdBook.id, indexedBook);
        existingBooks.set(duplicateBookKey(book), [
          ...(existingBooks.get(duplicateBookKey(book)) ?? []),
          indexedBook,
        ]);
      } else {
        result.matchedExistingRecordCount += 1;
      }

      const pages = archiveRestore?.pages ?? (await adapter.listColoringPages(createdBook.id));
      const pagesByNumber = new Map(pages.map(page => [page.pageNumber, page]));
      const ambiguousPageNumbers = new Set<number>();
      if (memberRefs.size && pagesByNumber.size !== pages.length) {
        const seen = new Set<number>();
        for (const page of pages) {
          if (seen.has(page.pageNumber)) ambiguousPageNumbers.add(page.pageNumber);
          seen.add(page.pageNumber);
        }
      }
      const intendedMetadataByPageRef = new Map(
        book.pages.map(page => [
          page.ref,
          snapshotArchivedColoringPage(
            page,
            getMappedPageMediumIds(page, coloringMediumIdsByRef, warnings)
          ),
        ])
      );
      const hasArchiveProvenance = Boolean(
        shouldUseArchiveRestore || wasCreated || recoveryCheckpoint?.bookId === createdBook.id
      );
      if (hasArchiveProvenance) {
        const pageCheckpoints: ColoringBookRecoveryCheckpoint['pages'] = {
          ...(recoveryCheckpoint?.bookId === createdBook.id ? recoveryCheckpoint.pages : {}),
        };
        for (const page of book.pages) {
          const createdPage = pagesByNumber.get(page.pageNumber);
          const intended = intendedMetadataByPageRef.get(page.ref);
          if (!createdPage || !intended) continue;
          if (pageCheckpoints[page.ref]?.pageId === createdPage.id) continue;
          if (!isPristineGeneratedColoringPage(createdPage)) continue;
          pageCheckpoints[page.ref] = {
            pageId: createdPage.id,
            baseline: snapshotCurrentColoringPage(createdPage),
            intended,
          };
        }
        const newRecoveryCheckpoint: ColoringBookRecoveryCheckpoint = {
          bookId: createdBook.id,
          pages: pageCheckpoints,
        };
        recoveryCheckpoint = newRecoveryCheckpoint;
        recoveryStore?.saveBook(book.ref, newRecoveryCheckpoint);
      }

      const tags = existingBook
        ? Array.from(new Set([...(existingBook.tags ?? []), ...book.tags]))
        : book.tags;
      await adapter.addColoringBookTags(createdBook.id, tags);
      if (existingBook) existingBook.tags = tags;

      for (const page of book.pages) {
        const createdPage = pagesByNumber.get(page.pageNumber);
        if (!createdPage) {
          warnings.push({
            code: 'missing-generated-page',
            message: `Could not find generated coloring page ${page.pageNumber}`,
            recordRef: page.ref,
          });
          continue;
        }

        result.refMap[page.ref] = createdPage.id;
        const intendedMetadata = intendedMetadataByPageRef.get(page.ref);
        if (!intendedMetadata) continue;
        const currentMetadata = snapshotCurrentColoringPage(createdPage);
        const pageCheckpoint =
          recoveryCheckpoint?.bookId === createdBook.id
            ? recoveryCheckpoint.pages[page.ref]
            : undefined;
        let metadataConflict = false;
        let metadataRestoreFailed = false;

        if (coloringPageMetadataMatches(currentMetadata, intendedMetadata)) {
          recoveryStore?.completePage(book.ref, page.ref);
        } else if (pageCheckpoint?.pageId === createdPage.id) {
          const baseline = pageCheckpoint.baseline;
          const checkpointIntended = pageCheckpoint.intended;
          if (!coloringPageMetadataMatches(checkpointIntended, intendedMetadata)) {
            metadataConflict = true;
          } else if (
            currentMetadata.updatedAt !== baseline.updatedAt ||
            !coloringPageMetadataMatches(currentMetadata, baseline)
          ) {
            metadataConflict = true;
          } else {
            try {
              await adapter.restoreColoringPageMetadata({
                pageId: createdPage.id,
                baseline,
                intended: intendedMetadata,
              });
              recoveryStore?.completePage(book.ref, page.ref);
            } catch (error) {
              captureRecoverableImportError(error, {
                source: 'archive_import',
                operation: 'restore_coloring_page_metadata',
                archive_schema_version: result.archiveSchemaVersion,
                status: 'partial',
                failed_count: result.errors.length + 1,
                warning_count: warnings.length,
              });
              if (isArchiveMetadataConflict(error)) {
                metadataConflict = true;
              } else {
                metadataRestoreFailed = true;
                result.errors.push(
                  error instanceof Error
                    ? `Page ${page.pageNumber} in ${book.title}: ${error.message}`
                    : `Could not restore page ${page.pageNumber} metadata in ${book.title}`
                );
              }
            }
          }
        } else {
          metadataConflict = true;
        }

        if (metadataConflict) {
          const message = `Page ${page.pageNumber} in ${book.title}: current metadata differs from the archive and no safe restore checkpoint matches it`;
          warnings.push({
            code: 'coloring-page-metadata-conflict',
            message,
            recordRef: page.ref,
          });
          result.errors.push(message);
          result.skippedRecordCount += 1;
        }
        if (metadataRestoreFailed) continue;
        if (
          (memberRefs.has(page.ref) || page.tags?.length) &&
          !ambiguousPageNumbers.has(page.pageNumber) &&
          (naturalKeyMatches.length <= 1 ||
            (archiveRestore && archiveRestore.bookId === archiveBookId))
        ) {
          const confirmedId = recoveryStore?.getConfirmedPage(page.ref);
          if (
            confirmedId === createdPage.id ||
            (!confirmedId &&
              !metadataConflict &&
              (!pageCheckpoint || pageCheckpoint.pageId === createdPage.id))
          ) {
            confirmedMembers.add(page.ref);
            recoveryStore?.confirmPage(page.ref, createdPage.id);
          }
        }

        if (page.tags?.length) {
          if (!confirmedMembers.has(page.ref) || !adapter.addColoringPageTags) {
            result.errors.push(
              'Could not safely restore tags for ' + book.title + ', page ' + page.pageNumber + '.'
            );
          } else {
            await adapter.addColoringPageTags(createdPage.id, page.tags);
          }
        }

        const presentPhotoPaths = page.photoPaths.filter(path => {
          if (bundle.zip.file(path)) return true;
          if (
            !warnings.some(
              warning => warning.code === 'missing-photo-file' && warning.path === path
            )
          ) {
            warnings.push({
              code: 'missing-photo-file',
              message: `Archive photo is missing: ${path}`,
              path,
            });
          }
          return false;
        });
        const skippedPhotoCount = Math.min(createdPage.photos.length, presentPhotoPaths.length);
        const remainingPhotoPaths = presentPhotoPaths.slice(skippedPhotoCount);
        let photoAppendFailed = false;
        let photoPreparationFailed = false;
        for (
          let batchStart = 0;
          batchStart < remainingPhotoPaths.length;
          batchStart += ARCHIVE_PAGE_PHOTO_BATCH_SIZE
        ) {
          try {
            const photoFiles: File[] = [];
            for (const path of remainingPhotoPaths.slice(
              batchStart,
              batchStart + ARCHIVE_PAGE_PHOTO_BATCH_SIZE
            )) {
              try {
                const photoFile = await loadPhotoFile(bundle.zip, path, warnings, extractionBudget);
                if (photoFile) photoFiles.push(photoFile);
              } catch (error) {
                const deferredCount = remainingPhotoPaths.length - batchStart - photoFiles.length;
                const message = `Page ${page.pageNumber} in ${book.title}, ${path}: ${error instanceof Error ? error.message : 'Photo preparation failed'}. Deferred ${deferredCount} photos; repair the source and retry the same archive.`;
                result.errors.push(message);
                result.deferredPagePhotoCount += deferredCount;
                warnings.push({
                  code: 'failed-coloring-page-photo-preparation',
                  message,
                  path,
                  recordRef: page.ref,
                });
                photoPreparationFailed = true;
                break;
              }
            }
            if (photoFiles.length > 0) {
              await adapter.appendColoringPagePhotos(createdPage.id, photoFiles);
              result.importedPhotoCount += photoFiles.length;
            }
            if (photoPreparationFailed) break;
          } catch (error) {
            captureRecoverableImportError(error, {
              source: 'archive_import',
              operation: 'append_coloring_page_photos',
              archive_schema_version: result.archiveSchemaVersion,
              status: 'partial',
              failed_count: result.errors.length + 1,
              warning_count: warnings.length,
            });
            result.errors.push(
              error instanceof Error
                ? `Page ${page.pageNumber} in ${book.title}: ${error.message}`
                : `Could not import page ${page.pageNumber} in ${book.title}`
            );
            photoAppendFailed = true;
            break;
          }
        }
        if (photoAppendFailed) continue;
        if (skippedPhotoCount > 0) {
          result.skippedRecordCount += skippedPhotoCount;
          result.skippedPagePhotoCount += skippedPhotoCount;
          warnings.push({
            code: 'skipped-existing-coloring-page-photos',
            message: `Page ${page.pageNumber}: skipped ${skippedPhotoCount} of ${
              presentPhotoPaths.length
            } archived photo${
              presentPhotoPaths.length === 1 ? '' : 's'
            } because this page already has ${createdPage.photos.length} photo${
              createdPage.photos.length === 1 ? '' : 's'
            }`,
            recordRef: page.ref,
          });
        }

        const archivedReferences = [
          ['strip', page.colorReference],
          ['swatch', page.swatchReference],
        ] as const;
        for (const [kind, reference] of archivedReferences) {
          if (!reference || !(reference.notes.trim() || reference.photoPaths.length)) continue;
          try {
            if (!adapter.restoreColorReference)
              throw new Error('Color reference restore is unavailable.');
            const restored = await adapter.restoreColorReference(
              createdPage.id,
              reference.notes,
              reference.photoPaths,
              async path => {
                const entry = bundle.zip.file(path);
                if (!entry) throw new Error(`Swatch photo is missing from this archive: ${path}`);
                const blob = await readBoundedBlob(
                  entry,
                  MAX_ARCHIVE_ENTRY_BYTES,
                  extractionBudget,
                  MAX_ARCHIVE_EXPANDED_BYTES
                );
                return normalizeImageFile(new File([blob], path.split('/').pop()!));
              },
              // Strip keys stay as they were so retrying an older import resumes in place.
              kind === 'strip' ? `${fingerprint}:${page.ref}` : `${fingerprint}:${page.ref}:swatch`,
              kind
            );
            applyColorReferenceRestoreProgress(result, reference.ref, restored);
          } catch (error) {
            captureRecoverableImportError(error, {
              source: 'archive_import',
              operation: 'restore_coloring_color_reference',
              archive_schema_version: result.archiveSchemaVersion,
              status: 'partial',
              failed_count: result.errors.length + 1,
              warning_count: warnings.length,
            });
            if (error instanceof PartialColorReferenceRestoreError) {
              applyColorReferenceRestoreProgress(result, reference.ref, error);
            }
            result.errors.push(
              error instanceof Error
                ? `Page ${page.pageNumber} in ${book.title}: ${error.message}`
                : `Could not restore ${kind === 'strip' ? 'strip' : 'swatch'} photos for page ${page.pageNumber} in ${book.title}`
            );
          }
        }

        if (page.colorKeys?.length) {
          try {
            if (!adapter.restoreColorKeys) throw new Error('Color key restore is unavailable.');
            const restored = await adapter.restoreColorKeys(
              createdPage.id,
              page.ref,
              page.colorKeys,
              fingerprint
            );
            Object.assign(result.refMap, restored.refMap);
            if (restored.outcome === 'skipped') {
              warnings.push({
                code: 'skipped-existing-coloring-color-keys',
                recordRef: page.ref,
                message: `Page ${page.pageNumber} in ${book.title} already has color keys. Saved keys were kept.`,
              });
            }
          } catch (error) {
            logger.error(
              'Color key restore failed',
              error instanceof Error ? error.message : 'Unknown restore error'
            );
            captureImportExportException(error, {
              source: 'archive_import',
              operation: 'restore_coloring_color_key',
              archive_schema_version: result.archiveSchemaVersion,
              status: 'partial',
              failed_count: result.errors.length + 1,
              warning_count: warnings.length,
            });
            result.errors.push(
              error instanceof ArchiveRestoreSignInError
                ? error.message
                : `Color keys for page ${page.pageNumber} in ${book.title} could not be restored. Export again and retry.`
            );
            // A changed archive or lost session makes every later write unsafe.
            if (error instanceof ArchiveRestoreSignInError || isArchiveMetadataConflict(error)) {
              restoreStopped = true;
              break;
            }
          }
        }

        if (page.progressNotes.length > 0) {
          const parentId = createdPage.id;
          await restoreProgressNotes({
            notes: page.progressNotes,
            listExisting: () => adapter.listColoringPageProgressNotes(parentId),
            ...journal,
            create: (note, image) => adapter.createColoringPageProgressNote(parentId, note, image),
            result,
          });
        }
      }
      if (archiveRestore && adapter.reconcileColoringBookMetrics) {
        await adapter.reconcileColoringBookMetrics(createdBook.id);
      }
      if (result.errors.length === errorCountBeforeBook) {
        recoveryStore?.completeBook(book.ref);
      }
    } catch (error) {
      captureRecoverableImportError(error, {
        source: 'archive_import',
        operation: 'import_coloring_book',
        archive_schema_version: result.archiveSchemaVersion,
        status: 'partial',
        failed_count: result.errors.length + 1,
        warning_count: warnings.length,
      });
      result.errors.push(error instanceof Error ? error.message : `Could not import ${book.title}`);
    }
  }

  if (collectionRestore && recoveryStore && bundle.manifest.collections?.length) {
    if (restoreStopped) {
      result.collections = {
        ...emptyCollectionImportCounts(),
        incomplete: bundle.manifest.collections.length,
        unavailableMemberships: bundle.manifest.collections.reduce(
          (count, collection) => count + collection.memberRefs.length,
          0
        ),
      };
    } else {
      try {
        await restoreArchiveCollections(bundle.manifest, result, confirmedMembers, recoveryStore, {
          ...collectionRestore,
          loadThumbnail: async path => {
            const entry = bundle.zip.file(path);
            if (!entry) return;
            return readBoundedBlob(
              entry,
              8 * 1024 * 1024,
              extractionBudget,
              MAX_ARCHIVE_EXPANDED_BYTES
            );
          },
        });
      } catch (error) {
        result.errors.push(
          error instanceof Error ? error.message : 'Collection restore was interrupted.'
        );
      }
    }
  }
  if (adapter.restoreCraftingDay && bundle.manifest.craftingDays && !restoreStopped) {
    for (const { day, craft, memberRefs } of bundle.manifest.craftingDays) {
      const ids = memberRefs
        .filter(ref => confirmedMembers.has(ref))
        .map(ref => result.refMap[ref])
        .filter(id => id !== undefined);
      if (ids.length !== memberRefs.length)
        result.errors.push(`Some projects for ${day} could not be matched to that crafting day.`);
      try {
        await adapter.restoreCraftingDay({
          day,
          craft,
          projects: craft === 'diamond' ? ids : [],
          pages: craft === 'coloring' ? ids : [],
        });
      } catch (error) {
        result.errors.push(
          error instanceof Error ? error.message : 'Crafting day restore was interrupted.'
        );
        break;
      }
    }
  }
  result.success = result.errors.length === 0 && !result.collections?.incomplete;
  return result;
}

export async function importOrganizedGlitterArchive(
  file: File,
  session?: ArchiveV3ImportSession,
  confirmCollectionMemberships?: ConfirmCollectionMemberships
): Promise<ArchiveImportResult> {
  if (!isAuthenticated()) {
    throw new Error('You must be logged in to import an archive');
  }
  const user = getCurrentUser();
  if (!user?.id) {
    throw new Error('You must be logged in to import an archive');
  }
  const importSession = session ?? {
    userId: user.id,
    getCurrentUserId: () => getCurrentUser()?.id ?? null,
  };
  const assertSession = () => assertArchiveImportSession(importSession);
  assertSession();

  const bundle = await readOrganizedGlitterArchive(file);
  const archiveFingerprint =
    bundle.archiveFingerprint ??
    (await fingerprintArchiveManifest(JSON.stringify(bundle.manifest)));
  assertSession();
  const { userId } = importSession;
  return withArchiveImportLock(`organized-glitter:archive-import:${userId}`, async () => {
    assertSession();
    let collectionRestore: RestoreArchiveCollectionsOptions | undefined;
    if (bundle.manifest.schemaVersion === TAG_ARCHIVE_SCHEMA_VERSION) {
      await ArchiveCollectionsService.assertTagRestoreAvailable(userId, importSession.signal);
      assertSession();
    }
    if (bundle.manifest.collections) {
      if (!collectionsEnabled()) {
        throw new Error(
          'To restore this backup, use the updated Organized Glitter web app with Collections available.'
        );
      }
      await ArchiveCollectionsService.assertRestoreAvailable(userId, importSession.signal);
      assertSession();
      collectionRestore = {
        userId,
        assertSession,
        confirm: confirmCollectionMemberships,
        async resolveRules(collection) {
          const rules: Pick<
            import('@/features/collections/types').CraftCollection,
            'auto_project_tag' | 'auto_page_tag'
          > = {};
          if (collection.autoProjectTag)
            [rules.auto_project_tag] = await getOrCreateDiamondTagIds(
              [collection.autoProjectTag],
              assertSession
            );
          assertSession();
          if (collection.autoPageTag)
            [rules.auto_page_tag] = await getOrCreateColoringTagIds(
              [collection.autoPageTag],
              assertSession
            );
          assertSession();
          return rules;
        },
      };
    }
    const adapter = createDefaultArchiveImportAdapter(userId, archiveFingerprint, assertSession);
    const recoveryStore = createArchiveImportRecoveryStore(userId, archiveFingerprint);
    return importArchiveBundle(
      { ...bundle, archiveFingerprint },
      adapter,
      recoveryStore,
      collectionRestore
    );
  });
}
