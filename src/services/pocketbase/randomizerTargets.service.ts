import { COLORING_BOOK_FORMAT_OPTIONS, optionLabel } from '@/constants/coloringBookMetadata';
import { getFileUrl, pb, resolveFileUrl } from '@/lib/pocketbase';
import {
  Collections,
  type ColoringBooksResponse,
  type ColoringPagesResponse,
  type ProjectsResponse,
} from '@/types/pocketbase.types';
import {
  COLORING_BOOK_STATUS_DOT,
  COLORING_BOOK_STATUS_LABEL,
  COLORING_PAGE_STATUS_DOT,
  COLORING_PAGE_STATUS_LABEL,
  PROJECT_STATUS_DOT,
} from '@/utils/statusColors';
import { COLORING_THUMBNAIL } from './coloringThumbnails';
import { ErrorHandler } from './base/ErrorHandler';
import { maxCollectionSelection } from '@/features/collections/libraryCollectionModel';
import type { RandomizerEligibility, RandomizerMode, RandomizerTarget } from '@/types/randomizer';

type ExpandedName = { name?: string };

interface TargetListOptions {
  collectionIds?: readonly string[] | null;
  signal?: AbortSignal;
}

interface ColoringPageTargetOptions extends TargetListOptions {
  bookId?: string;
}

type ExpandedProject = ProjectsResponse & {
  expand?: {
    company?: ExpandedName;
    artist?: ExpandedName;
  };
};

type ExpandedColoringBook = ColoringBooksResponse & {
  expand?: {
    publisher?: ExpandedName;
    illustrator?: ExpandedName;
  };
};

type ExpandedColoringPage = ColoringPagesResponse & {
  expand?: {
    book?: ExpandedColoringBook;
  };
};

const PROJECT_STATUS_LABELS: Record<string, string> = {
  wishlist: 'Wishlist',
  purchased: 'Purchased',
  stash: 'In stash',
  kitted: 'Kitted up',
  progress: 'In progress',
  onhold: 'On hold',
  completed: 'Completed',
  archived: 'Archived',
  destashed: 'Destashed',
};

const buildStatusFilter = (field: string, statuses: string[]): string => {
  if (statuses.length === 0) return 'id = "__none__"';

  const params = Object.fromEntries(statuses.map((status, index) => [`status${index}`, status]));
  const clauses = statuses.map((_, index) => `${field} = {:status${index}}`);

  return pb.filter(`(${clauses.join(' || ')})`, params);
};

function buildCollectionFilter(mode: RandomizerMode, collectionIds?: readonly string[] | null) {
  if (collectionIds == null) return '';
  const relation =
    mode === 'diamond'
      ? 'craft_collection_projects_via_project'
      : 'craft_collection_pages_via_page';
  const params = Object.fromEntries(collectionIds.map((id, index) => [`collection${index}`, id]));
  const clauses = collectionIds.map((_, index) => `${relation}.parent ?= {:collection${index}}`);
  return pb.filter(`(${clauses.join(' || ')})`, params);
}

function isBlockedScope(mode: RandomizerMode, collectionIds?: readonly string[] | null) {
  return (
    collectionIds != null &&
    (collectionIds.length === 0 ||
      collectionIds.length > maxCollectionSelection ||
      mode === 'coloring-book')
  );
}

function uniqueRecords<T extends { id: string }>(records: T[]): T[] {
  return [...new Map(records.map(record => [record.id, record])).values()];
}

function projectSubtitle(record: ExpandedProject): string {
  return [record.expand?.company?.name, record.expand?.artist?.name].filter(Boolean).join(', ');
}

function bookSubtitle(record: ExpandedColoringBook): string {
  return [record.expand?.publisher?.name, record.expand?.illustrator?.name]
    .filter(Boolean)
    .join(', ');
}

function pageSubtitle(record: ExpandedColoringPage): string {
  const book = record.expand?.book;
  const bookContext = book ? bookSubtitle(book) : '';
  const pieces = [book?.title, bookContext].filter(Boolean);
  return pieces.join(', ');
}

function toDiamondTarget(record: ExpandedProject): RandomizerTarget {
  const subtitle = projectSubtitle(record);
  const imageUrl = record.image
    ? getFileUrl({ id: record.id, collectionName: Collections.Projects }, record.image, '600x400')
    : undefined;

  return {
    id: record.id,
    mode: 'diamond',
    targetType: 'diamond_project',
    title: record.title,
    subtitle,
    imageUrl,
    href: `/projects/${record.id}`,
    statusLabel: PROJECT_STATUS_LABELS[record.status] ?? record.status,
    statusDotClassName: PROJECT_STATUS_DOT[record.status],
    drillShape: record.drill_shape || undefined,
    width: record.width ?? undefined,
    height: record.height ?? undefined,
    totalDiamonds: record.total_diamonds ?? undefined,
    selectedMetadata: {
      project: record.id,
      company: record.expand?.company?.name ?? '',
      artist: record.expand?.artist?.name ?? '',
    },
  };
}

function toBookTarget(record: ExpandedColoringBook): RandomizerTarget {
  const subtitle = [
    optionLabel(COLORING_BOOK_FORMAT_OPTIONS, record.book_format),
    bookSubtitle(record),
  ]
    .filter(Boolean)
    .join(', ');
  const imageUrl = record.cover_image
    ? resolveFileUrl(Collections.ColoringBooks, record.id, record.cover_image, COLORING_THUMBNAIL)
    : undefined;

  return {
    id: record.id,
    mode: 'coloring-book',
    targetType: 'coloring_book',
    title: record.title,
    subtitle,
    imageUrl,
    href: `/coloring/${record.id}`,
    completionPercentage: record.total_pages > 0 ? record.completion_percentage : undefined,
    statusLabel: COLORING_BOOK_STATUS_LABEL[record.status],
    statusDotClassName: COLORING_BOOK_STATUS_DOT[record.status],
    selectedMetadata: {
      coloringBook: record.id,
      publisher: record.expand?.publisher?.name ?? '',
      illustrator: record.expand?.illustrator?.name ?? '',
    },
  };
}

function toPageTarget(record: ExpandedColoringPage): RandomizerTarget {
  const book = record.expand?.book;
  const title = `Page ${record.page_number}`;
  const [leadPhoto] = record.photos ?? [];
  const imageUrl = leadPhoto
    ? resolveFileUrl(Collections.ColoringPages, record.id, leadPhoto, COLORING_THUMBNAIL)
    : book?.cover_image
      ? resolveFileUrl(Collections.ColoringBooks, book.id, book.cover_image, COLORING_THUMBNAIL)
      : undefined;

  return {
    id: record.id,
    mode: 'coloring-page',
    targetType: 'coloring_page',
    title,
    subtitle: pageSubtitle(record),
    imageUrl,
    href: book ? `/coloring/${book.id}/pages/${record.id}` : `/coloring`,
    statusLabel: COLORING_PAGE_STATUS_LABEL[record.status],
    statusDotClassName: COLORING_PAGE_STATUS_DOT[record.status],
    selectedMetadata: {
      coloringPage: record.id,
      coloringBook: book?.id ?? '',
      pageNumber: record.page_number,
    },
  };
}

export class RandomizerTargetsService {
  static async listPinnedTargets(userId: string, keys: string[], signal: AbortSignal) {
    return ErrorHandler.handleAsync(async () => {
      const targets: RandomizerTarget[] = [];
      for (const type of ['diamond_project', 'coloring_book', 'coloring_page'] as const) {
        const ids = keys.filter(key => key.startsWith(type + ':')).map(key => key.split(':')[1]);
        for (let start = 0; start < ids.length; start += 50) {
          const matches = ids.slice(start, start + 50).map(id => pb.filter('id = {:id}', { id }));
          const owner = type === 'coloring_page' ? 'book.user' : 'user';
          const filter =
            pb.filter(owner + ' = {:userId}', { userId }) + ' && (' + matches.join(' || ') + ')';
          const options = { filter, signal, requestKey: null };
          if (type === 'diamond_project') {
            const projects = await pb
              .collection(Collections.Projects)
              .getFullList<ExpandedProject>({ ...options, expand: 'company,artist' });
            targets.push(...projects.map(toDiamondTarget));
          } else if (type === 'coloring_book') {
            const books = await pb
              .collection(Collections.ColoringBooks)
              .getFullList<ExpandedColoringBook>({ ...options, expand: 'publisher,illustrator' });
            targets.push(...books.map(toBookTarget));
          } else {
            const pages = await pb
              .collection(Collections.ColoringPages)
              .getFullList<ExpandedColoringPage>({
                ...options,
                expand: 'book,book.publisher,book.illustrator',
              });
            targets.push(...pages.map(toPageTarget));
          }
        }
      }
      return targets;
    }, 'RandomizerTargets.listPinnedTargets');
  }

  static async hasTargets(
    userId: string,
    mode: RandomizerMode,
    { collectionIds, signal, statuses }: TargetListOptions & { statuses?: string[] } = {}
  ): Promise<boolean> {
    if (isBlockedScope(mode, collectionIds)) return false;
    return ErrorHandler.handleAsync(async () => {
      const collection =
        mode === 'diamond'
          ? Collections.Projects
          : mode === 'coloring-book'
            ? Collections.ColoringBooks
            : Collections.ColoringPages;
      const ownerField = mode === 'coloring-page' ? 'book.user' : 'user';
      const result = await pb.collection(collection).getList(1, 1, {
        filter: [
          pb.filter(`${ownerField} = {:userId}`, { userId }),
          statuses ? buildStatusFilter('status', statuses) : '',
          buildCollectionFilter(mode, collectionIds),
        ]
          .filter(Boolean)
          .join(' && '),
        fields: 'id',
        skipTotal: true,
        signal,
      });
      return result.items.length > 0;
    }, 'RandomizerTargets.hasTargets');
  }

  static async listDiamondTargets(
    userId: string,
    eligibility: RandomizerEligibility,
    { collectionIds, signal }: TargetListOptions = {}
  ): Promise<RandomizerTarget[]> {
    if (isBlockedScope('diamond', collectionIds)) return [];
    return ErrorHandler.handleAsync(async () => {
      const filter = [
        pb.filter('user = {:userId}', { userId }),
        buildStatusFilter('status', eligibility.diamondStatuses),
        buildCollectionFilter('diamond', collectionIds),
      ]
        .filter(Boolean)
        .join(' && ');

      const records = await pb.collection(Collections.Projects).getFullList<ExpandedProject>({
        filter,
        sort: '-updated',
        expand: 'company,artist',
        signal,
      });

      return uniqueRecords(records).map(toDiamondTarget);
    }, 'RandomizerTargets.listDiamondTargets');
  }

  static async listColoringBookTargets(
    userId: string,
    eligibility: RandomizerEligibility,
    { collectionIds, signal }: TargetListOptions = {}
  ): Promise<RandomizerTarget[]> {
    if (isBlockedScope('coloring-book', collectionIds)) return [];
    return ErrorHandler.handleAsync(async () => {
      const filters = [
        pb.filter('user = {:userId}', { userId }),
        buildStatusFilter('status', eligibility.bookStatuses),
      ].filter(Boolean);

      const records = await pb
        .collection(Collections.ColoringBooks)
        .getFullList<ExpandedColoringBook>({
          filter: filters.join(' && '),
          sort: '-last_activity_at,-updated',
          expand: 'publisher,illustrator',
          signal,
        });

      return records.map(toBookTarget);
    }, 'RandomizerTargets.listColoringBookTargets');
  }

  static async listColoringPageTargets(
    userId: string,
    eligibility: RandomizerEligibility,
    { bookId, collectionIds, signal }: ColoringPageTargetOptions = {}
  ): Promise<RandomizerTarget[]> {
    if (isBlockedScope('coloring-page', collectionIds) || (bookId && collectionIds != null))
      return [];
    return ErrorHandler.handleAsync(async () => {
      const filters = [
        pb.filter('book.user = {:userId}', { userId }),
        bookId ? pb.filter('book = {:bookId}', { bookId }) : '',
        buildStatusFilter('status', eligibility.pageStatuses),
        buildCollectionFilter('coloring-page', collectionIds),
      ].filter(Boolean);

      const records = await pb
        .collection(Collections.ColoringPages)
        .getFullList<ExpandedColoringPage>({
          filter: filters.join(' && '),
          sort: '-updated',
          expand: 'book,book.publisher,book.illustrator',
          signal,
        });

      return uniqueRecords(records).map(toPageTarget);
    }, 'RandomizerTargets.listColoringPageTargets');
  }

  static async listTargets(
    userId: string,
    mode: RandomizerMode,
    eligibility: RandomizerEligibility,
    options: TargetListOptions = {}
  ): Promise<RandomizerTarget[]> {
    if (mode === 'coloring-book') {
      return this.listColoringBookTargets(userId, eligibility, options);
    }

    if (mode === 'coloring-page') {
      return this.listColoringPageTargets(userId, eligibility, options);
    }

    return this.listDiamondTargets(userId, eligibility, options);
  }
}
