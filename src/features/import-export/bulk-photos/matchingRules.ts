import type {
  BulkPhotoLibrary,
  BulkPhotoManifestEntry,
  BulkPhotoMatch,
  BulkPhotoTargetType,
} from '@/features/import-export/bulk-photos/types';
import type { indexManifestPaths } from '@/features/import-export/bulk-photos/photoImportManifest';
import {
  defaultTargetTypeByKind,
  isTargetTypeForKind,
  kindForTargetType,
  parsePhotoTargetRef,
} from '@/features/import-export/bulk-photos/targetKinds';

const PROGRESS_TOKENS = new Set(['progress', 'wip', 'note', 'notes']);

function normalizeText(value: string): string {
  // NFKC would turn marks such as ™ and ½ into letters and digits.
  const words = value
    .replace(/[\p{S}\p{No}]/gu, ' ')
    .normalize('NFKC')
    .toLowerCase()
    .match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu);
  return words?.join(' ') ?? '';
}

function compact(value: string): string {
  return normalizeText(value).replace(/\s+/g, '');
}

function pathStems(path: string): string[] {
  return path.split(/[\\/]/).map(segment => segment.replace(/\.[a-z0-9]+$/i, ''));
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function indexIds<T extends { id: string }>(items: T[]) {
  const positions = new Map<string, number>();
  const unusual: { position: number; pattern: RegExp }[] = [];
  items.forEach(({ id }, position) => {
    const key = id.toLowerCase();
    if (/^[a-z0-9]+$/.test(key)) {
      if (!positions.has(key)) positions.set(key, position);
    } else {
      unusual.push({
        position,
        pattern: new RegExp(`(^|[^a-z0-9])${escapeRegex(key)}([^a-z0-9]|$)`),
      });
    }
  });

  return (tokens: string[], segments: string[]): T | undefined => {
    // Library order wins even when a later record appears first in the path.
    let first = items.length;
    for (const token of tokens) {
      const position = positions.get(token);
      if (position !== undefined && position < first) first = position;
    }
    for (const { position, pattern } of unusual) {
      if (position >= first) break;
      if (segments.some(segment => pattern.test(segment))) return items[position];
    }
    return items[first];
  };
}

export function indexPhotoIds(library: BulkPhotoLibrary) {
  return {
    project: indexIds(library.diamondProjects),
    book: indexIds(library.coloringBooks),
    page: indexIds(library.coloringPages),
  };
}

function hasProgressToken(path: string): boolean {
  return pathStems(path)
    .flatMap(segment => segment.toLowerCase().split(/[^a-z0-9]+/))
    .some(token => PROGRESS_TOKENS.has(token));
}

function labelForTarget(
  targetType: BulkPhotoTargetType,
  target: { title?: string; pageNumber?: number; bookTitle?: string }
): string {
  if (targetType === 'coloring-page-photo' || targetType === 'coloring-page-progress-note') {
    return `${target.bookTitle ?? 'Coloring book'}, page ${target.pageNumber ?? ''}`.trim();
  }
  return target.title ?? 'Matched record';
}

function manifestMatch(
  manifest: BulkPhotoManifestEntry,
  library: BulkPhotoLibrary
): BulkPhotoMatch | null {
  const invalidManifestMatch = (reason: string): BulkPhotoMatch => ({
    confidence: 'unmatched',
    reason,
    date: manifest.date,
    note: manifest.note,
  });

  if (manifest.targetRef) {
    const ref = parsePhotoTargetRef(manifest.targetRef);
    if (!ref) return invalidManifestMatch('Manifest target reference is invalid');
    const targetType = manifest.targetType ?? defaultTargetTypeByKind[ref.kind];
    if (!isTargetTypeForKind(ref.kind, targetType)) {
      return invalidManifestMatch('Manifest target type does not match its reference kind');
    }
    const target =
      ref.kind === 'project'
        ? library.diamondProjects.find(item => item.id === ref.id)
        : ref.kind === 'coloring-book'
          ? library.coloringBooks.find(item => item.id === ref.id)
          : library.coloringPages.find(item => item.id === ref.id);
    if (!target) return invalidManifestMatch('Manifest target reference was not found');
    return {
      targetType,
      targetId: target.id,
      targetLabel: labelForTarget(targetType, target),
      confidence: 'manifest',
      reason: 'Manifest target reference',
      date: manifest.date,
      note: manifest.note,
    };
  }

  if (manifest.title) {
    const normalizedTitle = compact(manifest.title);
    if (!normalizedTitle) return invalidManifestMatch('Manifest project title was not found');
    const projects = library.diamondProjects.filter(
      item => compact(item.title) === normalizedTitle
    );
    if (projects.length > 1)
      return invalidManifestMatch('Manifest project title is ambiguous; select a target reference');
    const project = projects[0];
    if (!project) return invalidManifestMatch('Manifest project title was not found');
    const targetType = manifest.targetType ?? 'project-cover';
    if (!isTargetTypeForKind('project', targetType)) {
      return invalidManifestMatch('Manifest target type does not match its project title');
    }
    return {
      targetType,
      targetId: project.id,
      targetLabel: labelForTarget(targetType, project),
      confidence: 'manifest',
      reason: 'Manifest title',
      date: manifest.date,
      note: manifest.note,
    };
  }

  return null;
}

function exactIdMatch(path: string, ids: ReturnType<typeof indexPhotoIds>): BulkPhotoMatch | null {
  const segments = path.split(/[\\/]/).map(segment => segment.toLowerCase());
  const tokens = segments.flatMap(segment => segment.split(/[^a-z0-9]+/));
  const project = ids.project(tokens, segments);
  if (project) {
    const targetType = hasProgressToken(path) ? 'project-progress-note' : 'project-cover';
    return {
      targetType,
      targetId: project.id,
      targetLabel: labelForTarget(targetType, project),
      confidence: 'high',
      reason: 'Filename or folder contains the project ID',
    };
  }

  const book = ids.book(tokens, segments);
  if (book) {
    return {
      targetType: 'coloring-book-cover',
      targetId: book.id,
      targetLabel: labelForTarget('coloring-book-cover', book),
      confidence: 'high',
      reason: 'Filename or folder contains the coloring book ID',
    };
  }

  const page = ids.page(tokens, segments);
  if (page) {
    const targetType = hasProgressToken(path)
      ? 'coloring-page-progress-note'
      : 'coloring-page-photo';
    return {
      targetType,
      targetId: page.id,
      targetLabel: labelForTarget(targetType, page),
      confidence: 'high',
      reason: 'Filename or folder contains the coloring page ID',
    };
  }

  return null;
}

function pathTitleMatches(path: string, library: BulkPhotoLibrary) {
  const segments = pathStems(path).map(compact).filter(Boolean);
  return {
    projects: library.diamondProjects.filter(item => segments.includes(compact(item.title))),
    books: library.coloringBooks.filter(item => segments.includes(compact(item.title))),
  };
}

function ambiguousTitleMatch(): BulkPhotoMatch {
  return {
    confidence: 'unmatched',
    reason: 'Folder title is ambiguous; select a target manually',
  };
}

function exactTitleMatch(path: string, library: BulkPhotoLibrary): BulkPhotoMatch | null {
  const { projects, books } = pathTitleMatches(path, library);
  if (projects.length + books.length > 1) return ambiguousTitleMatch();
  const project = projects[0];
  if (project) {
    const targetType = hasProgressToken(path) ? 'project-progress-note' : 'project-cover';
    return {
      targetType,
      targetId: project.id,
      targetLabel: labelForTarget(targetType, project),
      confidence: 'high',
      reason: 'Folder name exactly matches the project title',
    };
  }

  const book = books[0];
  if (book) {
    return {
      targetType: 'coloring-book-cover',
      targetId: book.id,
      targetLabel: labelForTarget('coloring-book-cover', book),
      confidence: 'high',
      reason: 'Folder name exactly matches the coloring book title',
    };
  }

  return null;
}

function coloringPageNumberMatch(path: string, library: BulkPhotoLibrary): BulkPhotoMatch | null {
  const pageMatch =
    path.match(/(?:^|[\\/._\s-])(?:page|p)[\s_-]*(\d{1,4})(?=$|[\\/._\s-])/i) ??
    path.match(/(?:^|[\\/])(\d{1,4})(?:[\\/._-]|$)/);
  const pageNumber = pageMatch ? Number(pageMatch[1]) : NaN;
  if (!Number.isFinite(pageNumber)) return null;

  const { projects, books } = pathTitleMatches(path, library);
  if (projects.length + books.length > 1) return ambiguousTitleMatch();
  if (projects.length) return null;
  const book = books[0];
  const pages = library.coloringPages.filter(
    item => item.pageNumber === pageNumber && (!book || item.bookId === book.id)
  );
  if (pages.length > 1) {
    return {
      confidence: 'unmatched',
      reason: 'Choose a book and page. More than one page matches this number.',
    };
  }
  const [page] = pages;
  if (!page && book) {
    return {
      confidence: 'unmatched',
      reason: 'Page ' + pageNumber + ' was not found in this book. Choose a page.',
    };
  }
  if (!page) return null;

  const targetType = hasProgressToken(path) ? 'coloring-page-progress-note' : 'coloring-page-photo';

  return {
    targetType,
    targetId: page.id,
    targetLabel: labelForTarget(targetType, page),
    confidence: book ? 'high' : 'medium',
    reason: book ? 'Book folder and page number match' : 'Coloring page number match',
  };
}

function filenameTokenMatch(path: string, library: BulkPhotoLibrary): BulkPhotoMatch | null {
  const normalizedPath = compact(path);
  const project = library.diamondProjects.find(project =>
    normalizeText(project.title)
      .split(/\s+/)
      .filter(token => token.length > 2)
      .some(token => normalizedPath.includes(token))
  );

  if (project) {
    const targetType = hasProgressToken(path) ? 'project-progress-note' : 'project-cover';
    return {
      targetType,
      targetId: project.id,
      targetLabel: labelForTarget(targetType, project),
      confidence: 'low',
      reason: 'Filename token matches the project title',
    };
  }

  return null;
}

export function matchPhotoFile(
  path: string,
  library: BulkPhotoLibrary,
  findManifest: ReturnType<typeof indexManifestPaths>,
  ambiguousBasenames: Set<string>,
  ids: ReturnType<typeof indexPhotoIds>
): BulkPhotoMatch {
  const manifest = findManifest(path, ambiguousBasenames);
  if (manifest) {
    const match = manifestMatch(manifest, library);
    if (match) return match;
  }

  const match: BulkPhotoMatch = exactIdMatch(path, ids) ??
    coloringPageNumberMatch(path, library) ??
    exactTitleMatch(path, library) ??
    filenameTokenMatch(path, library) ?? {
      confidence: 'unmatched',
      reason: 'No matching record found',
    };
  if (!manifest) return match;

  const { targetType, date, note } = manifest;
  if (
    targetType &&
    match.targetType &&
    !isTargetTypeForKind(kindForTargetType(match.targetType), targetType)
  ) {
    return {
      confidence: 'unmatched',
      reason: 'Manifest target type does not match the record found in the file path',
      date,
      note,
    };
  }
  return { ...match, targetType: targetType ?? match.targetType, date, note };
}
