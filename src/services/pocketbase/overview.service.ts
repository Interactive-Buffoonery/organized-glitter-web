import { pageActivity } from './coloringActivity';
import { createLogger } from '@/utils/logger';
import { pb, resolveFileUrl } from '@/lib/pocketbase';
import {
  Collections,
  ColoringPagesStatusOptions,
  type ColoringBooksResponse,
  type ColoringPagesResponse,
  type ProjectsResponse,
  ProjectsStatusOptions,
} from '@/types/pocketbase.types';
import { COLORING_THUMBNAIL } from './coloringThumbnails';
import { collectionMembershipFilter } from '@/services/pocketbase/base/noteFeedScope';
import { ErrorHandler } from '@/services/pocketbase/base/ErrorHandler';
import {
  NotesFeedService,
  type NotesFeedCraft,
  type NotesFeedTargetKey,
} from '@/services/pocketbase/notesFeed.service';
import type { VerticalToggles } from '@/services/pocketbase/dashboardSettings.service';
import { toExpandedProject } from '@/services/pocketbase/projectMappers';
import {
  detectUserTimezone,
  getCurrentDateInUserTimezone,
  toUserDateString,
  normalizeDateOnlyValue,
} from '@/utils/date/timezoneUtils';

export type OverviewCraftFilter = 'all' | 'diamond' | 'coloring';

type OverviewItemKind = 'diamond-project' | 'coloring-page';

export type OverviewStatusTone = 'progress' | 'kitted' | 'started' | 'muted';

export interface OverviewFeedItem {
  id: string;
  key: string;
  kind: OverviewItemKind;
  craft: Exclude<OverviewCraftFilter, 'all'>;
  title: string;
  subtitle: string;
  thumbnailUrl: string | null;
  statusLabel: string;
  statusTone: OverviewStatusTone;
  activityLabel: string;
  href: string;
  sortAt: string;
  sortTitle: string;
}

export interface OverviewSnapshot {
  diamondActiveCount: number;
  coloringPageInProgressCount: number;
  diamondCompletedThisMonthCount: number;
  coloringPageCompletedThisMonthCount: number;
}

export interface OverviewData {
  isLibraryEmpty: boolean;
  generatedAt: string;
  items: OverviewFeedItem[];
  snapshot: OverviewSnapshot;
}

export interface NoteTarget {
  href?: string;
  id: string;
  kind: OverviewItemKind;
  craft: Exclude<OverviewCraftFilter, 'all'>;
  title: string;
  subtitle: string;
  thumbnailUrl: string | null;
  updatedAt: string;
}

type ExpandedColoringBookRecord = ColoringBooksResponse & {
  expand?: {
    publisher?: { name?: string };
    illustrator?: { name?: string };
  };
};

type ExpandedColoringPageRecord = ColoringPagesResponse & {
  expand?: {
    book?: ExpandedColoringBookRecord;
  };
};

const EMPTY_OVERVIEW_DATA: OverviewData = {
  isLibraryEmpty: false,
  generatedAt: '',
  items: [],
  snapshot: {
    diamondActiveCount: 0,
    coloringPageInProgressCount: 0,
    diamondCompletedThisMonthCount: 0,
    coloringPageCompletedThisMonthCount: 0,
  },
};

const MIN_NOTE_TARGET_SEARCH_LENGTH = 2;
const PROJECT_NOTE_TARGET_FIELDS =
  'id,user,title,image,updated,created,status,company,artist,expand.company.name,expand.artist.name';
const PAGE_NOTE_TARGET_EXPAND = 'book,book.publisher,book.illustrator';
const MONTH_DAY_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
});

const formatMonthDay = (value: string): string => {
  const localDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = localDateOnly ? new Date(`${value}T00:00:00`) : new Date(value);
  return MONTH_DAY_FORMATTER.format(date);
};

const getCurrentMonthRange = (timezone: string) => {
  const today = getCurrentDateInUserTimezone(timezone) || getCurrentDateInUserTimezone();
  const start = `${today.slice(0, 7)}-01`;
  const end = new Date(`${start}T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { start, end: end.toISOString().slice(0, 10) };
};

const getProjectSubtitle = (company?: string, artist?: string) => {
  const detail = [company, artist].filter(Boolean).join(', ');
  return detail ? `Diamond painting, ${detail}` : 'Diamond painting';
};

const getBookCoverUrl = (book: Pick<ColoringBooksResponse, 'id' | 'cover_image'>): string | null =>
  book.cover_image
    ? resolveFileUrl(Collections.ColoringBooks, book.id, book.cover_image, COLORING_THUMBNAIL)
    : null;

const getPageThumbnailUrl = (page: ExpandedColoringPageRecord): string | null => {
  const firstPhoto = page.photos?.[0];
  if (firstPhoto) {
    return resolveFileUrl(Collections.ColoringPages, page.id, firstPhoto, COLORING_THUMBNAIL);
  }
  return page.expand?.book ? getBookCoverUrl(page.expand.book) : null;
};

const normalizeNoteTargetSearchTerm = (searchTerm?: string): string => {
  const trimmed = searchTerm?.trim() ?? '';
  return trimmed.length >= MIN_NOTE_TARGET_SEARCH_LENGTH ? trimmed : '';
};

const toContainsSearchTerm = (searchTerm: string): string =>
  searchTerm.includes('%') || searchTerm.includes('_') ? searchTerm : `%${searchTerm}%`;

const extractPageNumberSearch = (searchTerm: string): number | null => {
  const match = searchTerm.match(/\d+/);
  if (!match) return null;

  const value = Number(match[0]);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
};

const buildProjectNoteTargetFilter = (userId: string, searchTerm: string): string => {
  if (!searchTerm) {
    return pb.filter('user = {:userId} && status = {:status}', {
      userId,
      status: ProjectsStatusOptions.progress,
    });
  }

  const term = toContainsSearchTerm(searchTerm);
  const ownershipAndStatus = pb.filter(
    'user = {:userId} && status != {:archived} && status != {:destashed}',
    {
      userId,
      archived: ProjectsStatusOptions.archived,
      destashed: ProjectsStatusOptions.destashed,
    }
  );
  const searchConditions = [
    pb.filter('title ~ {:term}', { term }),
    pb.filter('company.name ~ {:term}', { term }),
    pb.filter('artist.name ~ {:term}', { term }),
  ];

  return `${ownershipAndStatus} && (${searchConditions.join(' || ')})`;
};

const buildPageNoteTargetFilter = (userId: string, searchTerm: string): string => {
  if (!searchTerm) {
    return pb.filter('book.user = {:userId} && status = {:status}', {
      userId,
      status: ColoringPagesStatusOptions.in_progress,
    });
  }

  const term = toContainsSearchTerm(searchTerm);
  const pageNumber = extractPageNumberSearch(searchTerm);
  const searchConditions = [
    pb.filter('book.title ~ {:term}', { term }),
    pb.filter('revealed_subject ~ {:term}', { term }),
  ];

  if (pageNumber !== null) {
    searchConditions.push(pb.filter('page_number = {:pageNumber}', { pageNumber }));
  }

  return `${pb.filter('book.user = {:userId}', { userId })} && (${searchConditions.join(' || ')})`;
};

const mapProjectToNoteTarget = (record: ProjectsResponse): NoteTarget => {
  const project = toExpandedProject(record);
  return {
    id: project.id,
    href: `/projects/${project.id}`,
    kind: 'diamond-project',
    craft: 'diamond',
    title: project.title,
    subtitle: getProjectSubtitle(project.company, project.artist),
    thumbnailUrl: project.imageUrl
      ? resolveFileUrl(Collections.Projects, project.id, project.imageUrl, '600x400')
      : null,
    updatedAt: project.updatedAt,
  };
};

function pageLabels(page: ExpandedColoringPageRecord, scope: 'library' | 'book' = 'library') {
  const bookTitle = page.expand?.book?.title?.trim();
  const pageLabel = `Page ${page.page_number}`;
  if (!bookTitle) return { title: pageLabel, subtitle: 'Coloring' };
  return scope === 'book'
    ? { title: pageLabel, subtitle: `Coloring, ${bookTitle}` }
    : { title: bookTitle, subtitle: `${pageLabel}, Coloring` };
}

function mapPageToNoteTarget(
  page: ExpandedColoringPageRecord,
  scope: 'library' | 'book'
): NoteTarget {
  return {
    id: page.id,
    href: `/coloring/${page.book}/pages/${page.id}`,
    kind: 'coloring-page',
    craft: 'coloring',
    ...pageLabels(page, scope),
    thumbnailUrl: getPageThumbnailUrl(page),
    updatedAt: page.updated,
  };
}

const toNotesFeedTargetKey = (craft: NotesFeedCraft, id: string): NotesFeedTargetKey =>
  `${craft}:${id}`;

const logger = createLogger('OverviewService');

// No activity can also mean everything is on a wishlist, in storage or finished.
async function isLibraryEmpty(userId: string, diamond: boolean, coloring: boolean) {
  const options = {
    filter: pb.filter('user = {:userId}', { userId }),
    fields: 'id',
    skipTotal: true,
  };
  try {
    const [kits, books] = await Promise.all([
      diamond ? pb.collection(Collections.Projects).getList(1, 1, options) : null,
      coloring ? pb.collection(Collections.ColoringBooks).getList(1, 1, options) : null,
    ]);
    return !kits?.items.length && !books?.items.length;
  } catch (error) {
    logger.warn('Could not confirm an empty library', error);
    return false;
  }
}

const fetchDiamondLists = (userId: string, timezone: string, signal?: AbortSignal) => {
  const monthRange = getCurrentMonthRange(timezone);
  return Promise.all([
    pb.collection(Collections.Projects).getFullList<ProjectsResponse>({
      filter: buildProjectNoteTargetFilter(userId, ''),
      fields:
        'id,user,title,image,updated,created,status,company,artist,expand.company.name,expand.artist.name',
      sort: '-updated',
      expand: 'company,artist',
      requestKey: null,
      signal,
    }),
    pb.collection(Collections.Projects).getList(1, 1, {
      filter: pb.filter(
        'user = {:userId} && status = {:status} && date_completed >= {:start} && date_completed < {:end}',
        {
          userId,
          status: 'completed',
          start: monthRange.start,
          end: monthRange.end,
        }
      ),
      fields: 'id',
      requestKey: null,
      signal,
    }),
  ]);
};

const fetchColoringLists = (userId: string, timezone: string, signal?: AbortSignal) => {
  const monthRange = getCurrentMonthRange(timezone);
  return Promise.all([
    pb.collection(Collections.ColoringPages).getFullList<ExpandedColoringPageRecord>({
      filter: buildPageNoteTargetFilter(userId, ''),
      sort: '-updated',
      expand: 'book,book.publisher,book.illustrator',
      requestKey: null,
      signal,
    }),
    pb.collection(Collections.ColoringPages).getList(1, 1, {
      filter: pb.filter(
        'book.user = {:userId} && status = {:status} && completed_at >= {:start} && completed_at < {:end}',
        {
          userId,
          status: ColoringPagesStatusOptions.completed,
          start: monthRange.start,
          end: monthRange.end,
        }
      ),
      fields: 'id',
      requestKey: null,
      signal,
    }),
  ]);
};

const startLists = <T>(
  fetchLists: (userId: string, timezone: string, signal: AbortSignal) => Promise<T>,
  userId: string,
  timezone: string
) => {
  const controller = new AbortController();
  const lists = fetchLists(userId, timezone, controller.signal);
  // Whoever awaits the lists handles a failure. Nobody awaits a cancelled craft.
  lists.catch(() => {});
  return { lists, abort: () => controller.abort() };
};

/** Requests both crafts' Home lists before the craft settings are known. */
export const startOverviewLists = (userId: string, timezone: string) => ({
  diamond: startLists(fetchDiamondLists, userId, timezone),
  coloring: startLists(fetchColoringLists, userId, timezone),
});

export type EarlyOverviewLists = ReturnType<typeof startOverviewLists>;

export class OverviewService {
  static empty(): OverviewData {
    return {
      ...EMPTY_OVERVIEW_DATA,
      generatedAt: new Date().toISOString(),
    };
  }

  static async getNoteTargets(
    userId: string,
    options: { searchTerm?: string; verticals?: VerticalToggles; signal?: AbortSignal } = {}
  ): Promise<NoteTarget[]> {
    if (!userId) {
      return [];
    }

    const searchTerm = normalizeNoteTargetSearchTerm(options.searchTerm);
    const canUseDiamond = options.verticals?.diamond_painting ?? true;
    const canUseColoring = options.verticals?.coloring_books ?? true;

    return ErrorHandler.handleAsync(async () => {
      const [projectRecords, pageRecords] = await Promise.all([
        canUseDiamond
          ? pb.collection(Collections.Projects).getFullList<ProjectsResponse>({
              filter: buildProjectNoteTargetFilter(userId, searchTerm),
              fields: PROJECT_NOTE_TARGET_FIELDS,
              sort: '-updated',
              expand: 'company,artist',
              requestKey: null,
              signal: options.signal,
            })
          : Promise.resolve([] as ProjectsResponse[]),
        canUseColoring
          ? pb.collection(Collections.ColoringPages).getFullList<ExpandedColoringPageRecord>({
              filter: buildPageNoteTargetFilter(userId, searchTerm),
              sort: '-updated',
              expand: PAGE_NOTE_TARGET_EXPAND,
              requestKey: null,
              signal: options.signal,
            })
          : Promise.resolve([] as ExpandedColoringPageRecord[]),
      ]);

      return [
        ...projectRecords.map(mapProjectToNoteTarget),
        ...pageRecords.map(page => mapPageToNoteTarget(page, 'library')),
      ].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    }, 'Overview.getNoteTargets');
  }

  static async getCollectionNoteTargets(
    userId: string,
    options: {
      collectionIds: string[];
      page: number;
      searchTerm?: string;
      verticals?: VerticalToggles;
      bookId?: string;
      target?: Pick<NoteTarget, 'kind' | 'id'>;
      signal?: AbortSignal;
    }
  ) {
    if (!userId || !options.collectionIds.length) return { items: [], hasMore: false };

    const { collectionIds, page, verticals, bookId, target, signal } = options;
    const search = normalizeNoteTargetSearchTerm(options.searchTerm);
    const perPage = 24;
    const query = { requestKey: null, signal, sort: '-updated,-id' };
    const allowedBook = pb.filter('book.status != {:archived} && book.status != {:destashed}', {
      archived: 'archived',
      destashed: 'destashed',
    });
    const ownership = pb.filter('book.user = {:userId}', { userId });
    const pageFilter = [
      search ? buildPageNoteTargetFilter(userId, search) : ownership,
      allowedBook,
      collectionMembershipFilter('page', collectionIds),
      bookId ? pb.filter('book = {:bookId}', { bookId }) : '',
      target ? pb.filter('id = {:id}', { id: target.id }) : '',
    ]
      .filter(Boolean)
      .join(' && ');
    const projectFilter = [
      search
        ? buildProjectNoteTargetFilter(userId, search)
        : pb.filter('user = {:userId} && status != {:archived} && status != {:destashed}', {
            userId,
            archived: 'archived',
            destashed: 'destashed',
          }),
      collectionMembershipFilter('project', collectionIds),
      target ? pb.filter('id = {:id}', { id: target.id }) : '',
    ]
      .filter(Boolean)
      .join(' && ');

    return ErrorHandler.handleAsync(async () => {
      const [kits, pages] = await Promise.all([
        !bookId &&
        verticals?.diamond_painting !== false &&
        (!target || target.kind === 'diamond-project')
          ? pb.collection(Collections.Projects).getList<ProjectsResponse>(page, perPage, {
              ...query,
              filter: projectFilter,
              fields: PROJECT_NOTE_TARGET_FIELDS,
              expand: 'company,artist',
            })
          : undefined,
        verticals?.coloring_books !== false && (!target || target.kind === 'coloring-page')
          ? pb
              .collection(Collections.ColoringPages)
              .getList<ExpandedColoringPageRecord>(page, perPage, {
                ...query,
                filter: pageFilter,
                expand: PAGE_NOTE_TARGET_EXPAND,
              })
          : undefined,
      ]);
      const items = [
        ...(kits?.items.map(mapProjectToNoteTarget) ?? []),
        ...(pages?.items.map(record => ({
          ...mapPageToNoteTarget(record, bookId ? 'book' : 'library'),
          ...(record.expand?.book?.is_mystery && !record.revealed_subject?.trim()
            ? { thumbnailUrl: record.expand.book ? getBookCoverUrl(record.expand.book) : null }
            : {}),
        })) ?? []),
      ];
      return {
        items: items.sort((left, right) =>
          (right.updatedAt ?? '').localeCompare(left.updatedAt ?? '')
        ),
        hasMore: page < Math.max(kits?.totalPages ?? 0, pages?.totalPages ?? 0),
      };
    }, 'Overview.getCollectionNoteTargets');
  }

  static async getPagesForBook(userId: string, bookId: string): Promise<NoteTarget[]> {
    if (!userId || !bookId) {
      return [];
    }

    return ErrorHandler.handleAsync(async () => {
      const pages = await pb
        .collection(Collections.ColoringPages)
        .getFullList<ExpandedColoringPageRecord>({
          filter: pb.filter('book.user = {:userId} && book = {:bookId}', { userId, bookId }),
          sort: 'page_number',
          expand: PAGE_NOTE_TARGET_EXPAND,
          requestKey: null,
        });

      return pages.map(page => mapPageToNoteTarget(page, 'book'));
    }, 'Overview.getPagesForBook');
  }

  static async getOverviewData(
    userId: string,
    verticals?: VerticalToggles,
    timezone = detectUserTimezone(),
    early?: EarlyOverviewLists
  ): Promise<OverviewData> {
    if (!userId) {
      return this.empty();
    }

    return ErrorHandler.handleAsync(async () => {
      const canUseDiamond = verticals?.diamond_painting ?? true;
      const canUseColoring = verticals?.coloring_books ?? true;
      if (!canUseDiamond) early?.diamond.abort();
      if (!canUseColoring) early?.coloring.abort();

      const [[projectRecords, completedProjects], [activePages, completedPages]] =
        await Promise.all([
          canUseDiamond
            ? (early?.diamond.lists ?? fetchDiamondLists(userId, timezone))
            : ([[], { totalItems: 0 }] as const),
          canUseColoring
            ? (early?.coloring.lists ?? fetchColoringLists(userId, timezone))
            : ([[], { totalItems: 0 }] as const),
        ]);

      const projects = projectRecords.map(record => toExpandedProject(record));
      const latestNotesByTarget = await NotesFeedService.listLatestByTargets({
        userId,
        targets: [
          ...projects.map(project => ({ craft: 'diamond' as const, id: project.id })),
          ...activePages.map(page => ({ craft: 'coloring' as const, id: page.id })),
        ],
      });

      const diamondItems: OverviewFeedItem[] = projects.map(project => {
        const latestNote = latestNotesByTarget[toNotesFeedTargetKey('diamond', project.id)];
        return {
          id: project.id,
          key: `diamond-project-${project.id}`,
          kind: 'diamond-project',
          craft: 'diamond',
          title: project.title,
          subtitle: getProjectSubtitle(project.company, project.artist),
          thumbnailUrl: project.imageUrl
            ? resolveFileUrl(Collections.Projects, project.id, project.imageUrl, '600x400')
            : null,
          statusLabel: 'In progress',
          statusTone: 'progress',
          activityLabel: latestNote
            ? `Last note: ${formatMonthDay(latestNote.date)}`
            : 'No notes yet',
          href: `/projects/${project.id}`,
          sortAt:
            normalizeDateOnlyValue(latestNote?.date) ||
            toUserDateString(project.updatedAt, timezone) ||
            project.updatedAt,
          sortTitle: project.title,
        };
      });

      const pageItems: OverviewFeedItem[] = activePages.map(page => {
        const book = page.expand?.book;
        const latestNote = latestNotesByTarget[toNotesFeedTargetKey('coloring', page.id)];
        const activity = pageActivity(page, latestNote?.date, timezone);
        return {
          id: page.id,
          key: `coloring-page-${page.id}`,
          kind: 'coloring-page',
          craft: 'coloring',
          ...pageLabels(page),
          thumbnailUrl: getPageThumbnailUrl(page),
          statusLabel: 'In progress',
          statusTone: 'progress',
          activityLabel: activity
            ? `Last activity: ${formatMonthDay(activity.date)}, ${activity.kind}`
            : 'No activity yet',
          href: `/coloring/${page.book}/pages/${page.id}`,
          sortAt: activity?.date || toUserDateString(page.updated, timezone) || page.updated,
          sortTitle: `${book?.title ?? 'Coloring'} ${page.page_number}`,
        };
      });

      const items = [...diamondItems, ...pageItems].sort(
        (a, b) => new Date(b.sortAt).getTime() - new Date(a.sortAt).getTime()
      );

      return {
        generatedAt: new Date().toISOString(),
        isLibraryEmpty:
          items.length === 0 &&
          completedProjects.totalItems === 0 &&
          completedPages.totalItems === 0 &&
          (await isLibraryEmpty(userId, canUseDiamond, canUseColoring)),
        items,
        snapshot: {
          diamondActiveCount: projects.length,
          coloringPageInProgressCount: activePages.length,
          diamondCompletedThisMonthCount: completedProjects.totalItems,
          coloringPageCompletedThisMonthCount: completedPages.totalItems,
        },
      };
    }, 'Overview.getOverviewData');
  }
}
