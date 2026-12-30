import { archiveColorKeySchema } from './colorKeySchema';
import { COLORING_BOOK_MAX_PAGES } from '@/constants/coloringBookMetadata';
import { ALBUM_LIMIT } from '@/features/project-cover-album/coverAlbumCommands';
import { assertArchiveManifestRecordLimits } from '@/features/import-export/archive/archiveImportLimits';
import {
  COLLECTION_ARCHIVE_SCHEMA_VERSION,
  CRAFTING_ARCHIVE_SCHEMA_VERSION,
  TAG_ARCHIVE_SCHEMA_VERSION,
  isLegacyArchiveSchemaVersion,
} from '@/features/import-export/archive/archiveManifestJson';
import {
  COLLECTION_DESCRIPTION_LIMIT,
  COLLECTION_NAME_LIMIT,
  validateCollectionDates,
  isCivilDay,
} from '@/features/collections/libraryCollectionModel';
import type {
  ArchiveWarning,
  OrganizedGlitterArchiveManifestV1,
} from '@/features/import-export/archive/types';

function isSafeArchivePath(path: string): boolean {
  if (!path || path.startsWith('/') || path.startsWith('\\')) return false;
  if (path.includes('\0') || /%00/i.test(path)) return false;
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(path);
  } catch {
    return false;
  }
  if (decodedPath.startsWith('/') || decodedPath.startsWith('\\')) return false;
  if (/^[a-zA-Z]:[\\/]/.test(decodedPath)) return false;
  const parts = decodedPath.replace(/\\/g, '/').split('/');
  return parts.every(part => part !== '..' && part !== '');
}

function assertSafeArchivePath(path: unknown): void {
  if (typeof path !== 'string' || !isSafeArchivePath(path)) {
    throw new Error(`Archive contains an unsafe file path: ${String(path)}`);
  }
}

function assertArray(value: unknown, name: string): asserts value is unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`Archive manifest is missing required ${name} array`);
  }
}

const RESTORE_KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function validTag(name: unknown) {
  return typeof name === 'string' && name.length > 0 && name.length <= 100 && name.trim() === name;
}

function validateArchiveLinks(
  manifest: OrganizedGlitterArchiveManifestV1,
  projects: Set<string>,
  pages: Set<string>
) {
  const tagged = manifest.schemaVersion === TAG_ARCHIVE_SCHEMA_VERSION;
  if (
    manifest.schemaVersion === CRAFTING_ARCHIVE_SCHEMA_VERSION ||
    (tagged && manifest.craftingDays !== undefined)
  ) {
    assertArray(manifest.craftingDays, 'crafting days');
    if (!manifest.craftingDays.length) throw new Error('Missing crafting days');
    const seen = new Set<string>();
    for (const mark of manifest.craftingDays) {
      if (
        !mark ||
        typeof mark.day !== 'string' ||
        !isCivilDay(mark.day) ||
        !['diamond', 'coloring', ''].includes(mark.craft) ||
        !Array.isArray(mark.memberRefs)
      ) {
        throw new Error('Invalid crafting day');
      }
      const key = mark.day + ':' + mark.craft;
      const allowed =
        mark.craft === 'diamond' ? projects : mark.craft === 'coloring' ? pages : undefined;
      if (
        seen.has(key) ||
        new Set(mark.memberRefs).size !== mark.memberRefs.length ||
        mark.memberRefs.length > 10000 ||
        mark.memberRefs.some(ref => !allowed?.has(ref))
      ) {
        throw new Error('Invalid crafting day or project reference');
      }
      seen.add(key);
    }
    if (manifest.collections === undefined) return;
  } else if (manifest.craftingDays !== undefined) {
    throw new Error('Crafting days require archive version 7');
  } else if (tagged) {
    if (manifest.collections === undefined) return;
  } else if (manifest.schemaVersion !== COLLECTION_ARCHIVE_SCHEMA_VERSION) {
    if (manifest.collections !== undefined) {
      throw new Error('Archive collections require archive version 6');
    }
    return;
  }

  assertArray(manifest.collections, 'collections');
  if (manifest.collections.length === 0) throw new Error('Archive version 6 requires collections');
  const keys = new Set<string>();
  for (const collection of manifest.collections) {
    if (
      !collection ||
      typeof collection !== 'object' ||
      typeof collection.restore_key !== 'string' ||
      !RESTORE_KEY_PATTERN.test(collection.restore_key) ||
      typeof collection.name !== 'string' ||
      !collection.name ||
      collection.name !== collection.name.trim() ||
      collection.name.length > COLLECTION_NAME_LIMIT ||
      typeof collection.description !== 'string' ||
      collection.description.length > COLLECTION_DESCRIPTION_LIMIT
    ) {
      throw new Error('Archive contains invalid collection metadata');
    }
    for (const name of [collection.autoProjectTag, collection.autoPageTag])
      if (name !== undefined && (!tagged || !validTag(name)))
        throw new Error('Invalid collection tag rule');
    if (keys.has(collection.restore_key)) {
      throw new Error('Archive contains a duplicate collection restore key');
    }
    keys.add(collection.restore_key);
    if (
      typeof collection.start_day !== 'string' ||
      typeof collection.end_day !== 'string' ||
      validateCollectionDates(collection.start_day, collection.end_day) !== null
    ) {
      throw new Error('Archive contains an invalid collection date range');
    }
    assertArray(collection.memberRefs, 'collection memberRefs');
    const seenMembers = new Set<string>();
    for (const ref of collection.memberRefs) {
      if (
        typeof ref !== 'string' ||
        !(ref.startsWith('project:')
          ? projects.has(ref)
          : ref.startsWith('coloring-page:') && pages.has(ref))
      ) {
        throw new Error('Archive contains an invalid collection member reference');
      }
      if (seenMembers.has(ref))
        throw new Error('Archive contains a duplicate collection member reference');
      seenMembers.add(ref);
    }
  }
}

export function validateArchiveManifest(value: unknown): OrganizedGlitterArchiveManifestV1 {
  if (!value || typeof value !== 'object') {
    throw new Error('Archive manifest must be an object');
  }

  const manifest = value as Partial<OrganizedGlitterArchiveManifestV1>;
  assertArchiveManifestRecordLimits(manifest);

  if (!isLegacyArchiveSchemaVersion(manifest.schemaVersion)) {
    throw new Error(`Unsupported archive schema version: ${String(manifest.schemaVersion)}`);
  }

  if (manifest.source !== 'organized-glitter') {
    throw new Error('Archive was not created by Organized Glitter');
  }

  assertArray(manifest.files, 'files');
  assertArray(manifest.diamondProjects, 'diamondProjects');
  if (!Array.isArray(manifest.coloringMediums)) {
    manifest.coloringMediums = [];
  }
  assertArray(manifest.coloringBooks, 'coloringBooks');
  assertArray(manifest.warnings, 'warnings');

  for (const file of manifest.files) {
    if (!file || typeof file !== 'object' || typeof file.path !== 'string') {
      throw new Error('Archive manifest contains an invalid file entry');
    }
    assertSafeArchivePath(file.path);
  }

  const diamondProjectRefs = new Set<string>();
  for (const project of manifest.diamondProjects) {
    if (
      !project.title ||
      typeof project.ref !== 'string' ||
      !project.ref.startsWith('project:') ||
      !project.ref.slice('project:'.length) ||
      typeof project.oldId !== 'string' ||
      !project.oldId
    ) {
      throw new Error('Archive manifest contains an invalid diamond project');
    }
    if (diamondProjectRefs.has(project.ref)) {
      throw new Error('Archive manifest contains a duplicate diamond project reference');
    }
    diamondProjectRefs.add(project.ref);
    if (
      project.colorCount !== undefined &&
      (!Number.isSafeInteger(project.colorCount) || project.colorCount < 0)
    ) {
      throw new Error('Archive diamond project colorCount must be a non-negative safe integer');
    }
    assertArray(project.tags, 'diamond project tags');
    assertArray(project.progressNotes, 'diamond project progressNotes');
    if (project.coverPhotoPath) assertSafeArchivePath(project.coverPhotoPath);
    if (project.albumPhotoPaths !== undefined) {
      assertArray(project.albumPhotoPaths, 'diamond project albumPhotoPaths');
      if (project.albumPhotoPaths.length > ALBUM_LIMIT) {
        throw new Error(`Archive diamond project has more than ${ALBUM_LIMIT} album photos`);
      }
      project.albumPhotoPaths.forEach(assertSafeArchivePath);
    }
    project.progressNotes.forEach(note => {
      if (note.imagePath) assertSafeArchivePath(note.imagePath);
    });
  }

  for (const medium of manifest.coloringMediums) {
    if (!medium.name || !medium.ref || !medium.oldId || !medium.type) {
      throw new Error('Archive manifest contains an invalid coloring medium');
    }
  }

  const colorKeyRefs = new Set<string>();
  const coloringBookRefs = new Set<string>();
  const coloringPageRefs = new Set<string>();
  for (const book of manifest.coloringBooks) {
    if (!book.title || !book.ref || !book.oldId) {
      throw new Error('Archive manifest contains an invalid coloring book');
    }
    if (coloringBookRefs.has(book.ref)) {
      throw new Error('Archive manifest contains a duplicate coloring book reference');
    }
    coloringBookRefs.add(book.ref);
    if (!Number.isSafeInteger(book.totalPages) || book.totalPages < 1) {
      throw new Error('Archive coloring book totalPages must be a positive safe integer');
    }
    assertArray(book.tags, 'coloring book tags');
    assertArray(book.pages, 'coloring book pages');
    const pageNumbers = new Set<number>();
    for (const page of book.pages) {
      if (!page.ref || !page.oldId) {
        throw new Error('Archive manifest contains an invalid coloring page');
      }
      if (
        page.tags !== undefined &&
        (manifest.schemaVersion !== TAG_ARCHIVE_SCHEMA_VERSION ||
          !Array.isArray(page.tags) ||
          !page.tags.every(validTag) ||
          new Set(page.tags).size !== page.tags.length)
      )
        throw new Error('Invalid coloring page tags');
      if (coloringPageRefs.has(page.ref)) {
        throw new Error('Archive manifest contains a duplicate coloring page reference');
      }
      coloringPageRefs.add(page.ref);
      if (
        !Number.isSafeInteger(page.pageNumber) ||
        page.pageNumber < 1 ||
        page.pageNumber > book.totalPages ||
        pageNumbers.has(page.pageNumber)
      ) {
        throw new Error('Archive coloring book contains an invalid or duplicate page number');
      }
      pageNumbers.add(page.pageNumber);
    }
    if (book.totalPages > COLORING_BOOK_MAX_PAGES && pageNumbers.size !== book.totalPages) {
      throw new Error(
        'Archive coloring books above 500 pages must include every declared page exactly once'
      );
    }
    if (book.coverPhotoPath) assertSafeArchivePath(book.coverPhotoPath);
    book.pages.forEach(page => {
      if (!Array.isArray(page.mediumRefs)) {
        page.mediumRefs = [];
      }
      if (page.mediumIds !== undefined) {
        assertArray(page.mediumIds, 'coloring page mediumIds');
      }
      if (page.colorKeys !== undefined) {
        assertArray(page.colorKeys, 'color keys');
        for (const key of page.colorKeys) {
          archiveColorKeySchema.parse(key);
          if (colorKeyRefs.has(key.ref))
            throw new Error('Archive contains a duplicate color key reference');
          colorKeyRefs.add(key.ref);
        }
      }
      for (const reference of [page.colorReference, page.swatchReference]) {
        if (reference === undefined) continue;
        if (
          !reference ||
          typeof reference.notes !== 'string' ||
          reference.notes.length > 100000 ||
          typeof reference.ref !== 'string' ||
          !reference.ref.startsWith('coloring-color-reference:')
        ) {
          throw new Error('Archive contains an invalid color reference');
        }
        assertArray(reference.photoPaths, 'swatch photoPaths');
        if (
          reference.photoPaths.length > 100 ||
          reference.photoPaths.some(path => typeof path !== 'string' || !isSafeArchivePath(path))
        ) {
          throw new Error('Archive contains invalid swatch photo paths');
        }
      }
      if (page.colorReference && page.colorReference.ref === page.swatchReference?.ref)
        throw new Error('Archive contains a duplicate color reference');
      assertArray(page.photoPaths, 'coloring page photoPaths');
      assertArray(page.progressNotes, 'coloring page progressNotes');
      page.mediumRefs.forEach(ref => {
        if (!ref.startsWith('coloring-medium:')) {
          throw new Error('Archive manifest contains an invalid coloring page medium reference');
        }
      });
      page.photoPaths.forEach(assertSafeArchivePath);
      page.progressNotes.forEach(note => {
        if (note.imagePath) assertSafeArchivePath(note.imagePath);
      });
    });
  }

  validateArchiveLinks(
    manifest as OrganizedGlitterArchiveManifestV1,
    diamondProjectRefs,
    coloringPageRefs
  );
  return manifest as OrganizedGlitterArchiveManifestV1;
}

function collectManifestPhotoPaths(manifest: OrganizedGlitterArchiveManifestV1): string[] {
  const paths = new Set<string>();

  manifest.files.forEach(file => {
    if (isSafeArchivePath(file.path)) paths.add(file.path);
  });

  manifest.diamondProjects.forEach(project => {
    if (project.coverPhotoPath) paths.add(project.coverPhotoPath);
    project.albumPhotoPaths?.forEach(path => paths.add(path));
    project.progressNotes.forEach(note => {
      if (note.imagePath) paths.add(note.imagePath);
    });
  });

  manifest.coloringBooks.forEach(book => {
    if (book.coverPhotoPath) paths.add(book.coverPhotoPath);
    book.pages.forEach(page => {
      page.photoPaths.forEach(path => paths.add(path));
      page.progressNotes.forEach(note => {
        if (note.imagePath) paths.add(note.imagePath);
      });
    });
  });

  return Array.from(paths);
}

export function findMissingOptionalPhotoWarnings(
  manifest: OrganizedGlitterArchiveManifestV1,
  availablePaths: Set<string>
): ArchiveWarning[] {
  return collectManifestPhotoPaths(manifest)
    .filter(path => !availablePaths.has(path))
    .map(path => ({
      code: 'missing-photo-file',
      message: `Archive manifest references a photo that is not present: ${path}`,
      path,
    }));
}
