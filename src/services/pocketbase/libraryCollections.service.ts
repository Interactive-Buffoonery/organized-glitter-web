import { collectionTitleFilter } from './collectionTitleFilter';
import type { ListResult } from 'pocketbase';
import { pb, resolveFileUrl } from '@/lib/pocketbase';
import type { CollectionMember, CraftCollection } from '@/features/collections/types';
import {
  COLLECTION_EDIT_LIMIT,
  collectionCovers,
  memberKey,
  type MembershipChange,
} from '@/features/collections/libraryCollectionModel';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import type {
  ColoringBooksResponse,
  ColoringPagesResponse,
  ProjectsResponse,
} from '@/types/pocketbase.types';
import { mapWithConcurrency } from './base/mapWithConcurrency';
import { requireUserId } from './base/requireUserId';
import { COLORING_THUMBNAIL } from './coloringThumbnails';

export type LibraryCollection = CraftCollection & { updated: string };
type Summary = LibraryCollection & {
  projectCount: number;
  pageCount: number;
  projectIds: string[];
  pageIds: string[];
};

export type CollectionMetadata = Pick<
  CraftCollection,
  'name' | 'description' | 'start_day' | 'end_day' | 'auto_project_tag' | 'auto_page_tag'
>;
export type CollectionHistory = { archived: boolean; destashed: boolean };
export type CollectionVisibility = {
  kits: boolean;
  pages: boolean;
  history: boolean | CollectionHistory;
};
export type CollectionTarget = CollectionMember & {
  kit?: Pick<ProjectsResponse, 'width' | 'height' | 'drill_shape' | 'status'>;
  pageStatus?: ColoringPagesResponse['status'];
  title: string;
  subtitle?: string;
  status?: string;
  bookId?: string;
  image?: string;
};
export type CollectionBook = {
  id: string;
  title: string;
  status?: string;
  image?: string;
  selectedPageIds: string[];
  matchingPages: number;
};
type PageRecord = ColoringPagesResponse<{ book?: ColoringBooksResponse }>;
type MemberRecord = { id: string; parent: string; project?: string; page?: string };
type PickerOptions = { page: number; search: string; history: boolean | CollectionHistory };
type ItemPickerOptions = PickerOptions & {
  kind: CollectionMember['kind'];
  bookId?: string;
  tagOnly?: boolean;
};
const parents = () => pb.collection('craft_collections');
const join = (kind: CollectionMember['kind']) =>
  pb.collection(kind === 'project' ? 'craft_collection_projects' : 'craft_collection_pages');
const options = (signal?: AbortSignal) => ({ requestKey: null, signal });
const PAGE_SIZE = 30;
// PocketBase refuses creates past 20 per 5 seconds by default. Waiting this long in total
// fits a full 100-item save.
const ADD_RETRY_MS = 1000;
const ADD_RETRY_LIMIT_MS = 45_000;

function ownerSession(user: string) {
  const session = captureSessionIdentity();
  const check = () => {
    requireUserId(user);
    if (!isCurrentSessionIdentity(session)) throw new Error('Account changed');
  };
  check();
  return check;
}

function projectTarget(record: ProjectsResponse): CollectionTarget {
  return {
    kind: 'project',
    id: record.id,
    title: record.title,
    status: record.status,
    image: resolveFileUrl('projects', record.id, record.image ?? '', COLORING_THUMBNAIL),
  };
}

function pageTarget(record: PageRecord): CollectionTarget {
  const book = record.expand?.book;
  const subject = record.revealed_subject?.trim();
  return {
    kind: 'page',
    id: record.id,
    bookId: record.book,
    status: book?.status,
    title: subject || `Page ${record.page_number}`,
    subtitle: subject
      ? `${book?.title ?? 'Coloring book'}, Page ${record.page_number}`
      : book?.title,
    image:
      book && (!book.is_mystery || subject)
        ? resolveFileUrl('coloring_pages', record.id, record.photos?.[0] ?? '', COLORING_THUMBNAIL)
        : undefined,
  };
}

function catalogFilter(
  user: string,
  kind: CollectionMember['kind'],
  history: boolean | CollectionHistory
) {
  const path = kind === 'page' ? 'book.' : '';
  return [
    pb.filter(`${path}user = {:user}`, { user }),
    ...(['archived', 'destashed'] as const)
      .filter(status => !(typeof history === 'boolean' ? history : history[status]))
      .map(status => `${path}status != "${status}"`),
  ];
}

function anyIds(ids: string[]) {
  return '(' + ids.map(id => pb.filter('id = {:id}', { id })).join(' || ') + ')';
}

async function coverTargets(
  user: string,
  kind: CollectionMember['kind'],
  ids: string[],
  history: boolean | CollectionHistory,
  signal?: AbortSignal
) {
  const unique = [...new Set(ids)];
  const chunks: string[][] = [];
  for (let index = 0; index < unique.length; index += PAGE_SIZE)
    chunks.push(unique.slice(index, index + PAGE_SIZE));
  const results = await mapWithConcurrency(chunks, 3, async chunk => {
    const filter = [...catalogFilter(user, kind, history), anyIds(chunk)].join(' && ');
    if (kind === 'project') {
      const page = await pb.collection('projects').getList<ProjectsResponse>(1, chunk.length, {
        ...options(signal),
        filter,
        fields: 'id,title,status,image',
        skipTotal: true,
      });
      return page.items.map(projectTarget);
    }
    const page = await pb.collection('coloring_pages').getList<PageRecord>(1, chunk.length, {
      ...options(signal),
      filter,
      expand: 'book',
      fields:
        'id,book,page_number,revealed_subject,photos,expand.book.title,expand.book.status,expand.book.is_mystery',
      skipTotal: true,
    });
    return page.items.map(pageTarget);
  });
  return results.flat();
}

export async function listCollectionShelf(
  user: string,
  page: number,
  search: string,
  visibility: CollectionVisibility,
  signal?: AbortSignal
) {
  const check = ownerSession(user);
  const summaries = await pb.send<ListResult<Summary>>('/api/og/collections', {
    ...options(signal),
    query: { page, perPage: PAGE_SIZE, q: search },
  });
  check();
  const [projects, pages] = await Promise.all([
    visibility.kits
      ? coverTargets(
          user,
          'project',
          summaries.items.flatMap(row => row.projectIds),
          visibility.history,
          signal
        )
      : [],
    visibility.pages
      ? coverTargets(
          user,
          'page',
          summaries.items.flatMap(row => row.pageIds),
          visibility.history,
          signal
        )
      : [],
  ]);
  check();
  const available = new Map([...projects, ...pages].map(entry => [memberKey(entry), entry]));
  return {
    ...summaries,
    items: summaries.items.map(row => ({
      ...row,
      covers: collectionCovers(
        row.projectIds.map(id => available.get(memberKey({ kind: 'project', id }))),
        row.pageIds.map(id => available.get(memberKey({ kind: 'page', id })))
      ),
    })),
  };
}

export async function getLibraryCollection(user: string, id: string, signal?: AbortSignal) {
  const check = ownerSession(user);
  const result = await parents().getOne<LibraryCollection>(id, options(signal));
  check();
  if (result.user !== user) throw new Error('Collection unavailable');
  return result;
}

export async function listItemCollections(
  user: string,
  item: CollectionMember,
  signal?: AbortSignal
) {
  const check = ownerSession(user);
  const table = item.kind === 'project' ? 'craft_collection_projects' : 'craft_collection_pages';
  const result = await parents().getFullList<LibraryCollection>({
    ...options(signal),
    filter: pb.filter(`user = {:user} && ${table}_via_parent.${item.kind} ?= {:id}`, {
      user,
      id: item.id,
    }),
    sort: 'name,id',
  });
  check();
  return result;
}

export async function listCollectionBooks(
  user: string,
  input: PickerOptions & { parent: string },
  signal?: AbortSignal
) {
  const check = ownerSession(user);
  const result = await pb
    .collection('coloring_books')
    .getList<ColoringBooksResponse>(input.page, PAGE_SIZE, {
      ...options(signal),
      filter: [
        ...catalogFilter(user, 'project', input.history),
        ...(input.search ? [collectionTitleFilter(pb, 'book', input.search)] : []),
      ].join(' && '),
      fields: 'id,title,status,cover_image',
      sort: 'title,id',
    });
  check();
  const books = result.items.map(book => pb.filter('book = {:id}', { id: book.id }));
  const selectedByBook = new Map<string, string[]>();
  const matches = new Map<string, number>();
  if (books.length && input.search) {
    const filter = [
      ...catalogFilter(user, 'page', input.history),
      `(${books.join(' || ')})`,
      pageTagFilter(input.search),
    ].join(' && ');
    for (let page = 1; ; page++) {
      const batch = await pb
        .collection('coloring_pages')
        .getList<Pick<PageRecord, 'book'>>(page, 500, {
          ...options(signal),
          fields: 'book',
          sort: 'id',
          skipTotal: true,
          filter,
        });
      check();
      for (const { book } of batch.items) matches.set(book, (matches.get(book) ?? 0) + 1);
      if (batch.items.length < batch.perPage) break;
    }
  }
  if (books.length) {
    const selected = await pb
      .collection('coloring_pages')
      .getFullList<Pick<PageRecord, 'id' | 'book'>>({
        ...options(signal),
        fields: 'id,book',
        filter: [
          pb.filter('book.user = {:user} && craft_collection_pages_via_page.parent ?= {:parent}', {
            user,
            parent: input.parent,
          }),
          `(${books.join(' || ')})`,
        ].join(' && '),
      });
    check();
    for (const { id, book } of selected) {
      const ids = selectedByBook.get(book);
      if (ids) ids.push(id);
      else selectedByBook.set(book, [id]);
    }
  }
  return {
    ...result,
    items: result.items.map((book): CollectionBook => ({
      id: book.id,
      title: book.title,
      status: book.status,
      image: resolveFileUrl('coloring_books', book.id, book.cover_image ?? '', COLORING_THUMBNAIL),
      matchingPages: matches.get(book.id) ?? 0,
      selectedPageIds: selectedByBook.get(book.id) ?? [],
    })),
  };
}

function pageTagFilter(search: string) {
  return pb.filter('coloring_page_tags_via_page.tag.name ?~ {:search}', { search });
}

export function collectionPageSearchFilter(search: string) {
  if (!search || search.toLowerCase() === 'page') return '';
  const pageNumber = search.match(/^(?:page\s+)?(\d+)$/i)?.[1];
  const match = pageNumber
    ? pb.filter('page_number = {:number}', { number: Number(pageNumber) })
    : pb.filter('revealed_subject ~ {:search}', { search });
  return '(' + match + ' || ' + pageTagFilter(search) + ')';
}

export async function listCollectionTargets(
  user: string,
  input: ItemPickerOptions,
  signal?: AbortSignal,
  memberOf?: string
): Promise<ListResult<CollectionTarget>> {
  const check = ownerSession(user);
  const { kind, history, bookId, search, page } = input;
  const filter = catalogFilter(user, kind, history);
  if (memberOf) {
    const via =
      kind === 'project'
        ? 'craft_collection_projects_via_project'
        : 'craft_collection_pages_via_page';
    filter.push(pb.filter(`${via}.parent ?= {:parent}`, { parent: memberOf }));
  }
  if (kind === 'project') {
    if (search) filter.push(collectionTitleFilter(pb, 'project', search));
    const result = await pb.collection('projects').getList<ProjectsResponse>(page, PAGE_SIZE, {
      ...options(signal),
      filter: filter.join(' && '),
      sort: 'title_sort,id',
      fields: memberOf ? 'id,title,status,image,width,height,drill_shape' : 'id,title,status,image',
    });
    check();
    return {
      ...result,
      items: result.items.map(record =>
        memberOf
          ? {
              ...projectTarget(record),
              kit: {
                width: record.width,
                height: record.height,
                drill_shape: record.drill_shape,
                status: record.status,
              },
            }
          : projectTarget(record)
      ),
    };
  }
  if (bookId) filter.push(pb.filter('book = {:bookId}', { bookId }));
  const pageFilter =
    input.tagOnly && search ? pageTagFilter(search) : collectionPageSearchFilter(search);
  if (pageFilter) filter.push(pageFilter);
  const result = await pb.collection('coloring_pages').getList<PageRecord>(page, PAGE_SIZE, {
    ...options(signal),
    filter: filter.join(' && '),
    expand: 'book',
    sort: 'book.title,page_number,id',
    fields:
      'id,book,page_number,status,revealed_subject,photos,expand.book.title,expand.book.status,expand.book.is_mystery',
  });
  check();
  return {
    ...result,
    items: result.items.map(record => ({ ...pageTarget(record), pageStatus: record.status })),
  };
}

export async function listTargetMembership(
  user: string,
  parent: string,
  kind: CollectionMember['kind'],
  ids: string[],
  signal?: AbortSignal
) {
  if (!ids.length) return [];
  const check = ownerSession(user);
  const targets = ids.map(id => pb.filter(`${kind} = {:id}`, { id })).join(' || ');
  const result = await join(kind).getList<MemberRecord>(1, ids.length, {
    ...options(signal),
    filter: pb.filter('parent = {:parent}', { parent }) + ` && (${targets})`,
    fields: kind,
    skipTotal: true,
  });
  check();
  return result.items.flatMap(row => row[kind] ?? []);
}

export async function listBookMemberships(user: string, book: string, signal?: AbortSignal) {
  const check = ownerSession(user);
  const rows = await join('page').getFullList<{
    parent: string;
    page: string;
    expand?: { parent?: { name: string } };
  }>({
    ...options(signal),
    filter: pb.filter('page.book = {:book} && parent.user = {:user}', { book, user }),
    expand: 'parent',
    fields: 'parent,page,expand.parent.name',
  });
  check();
  return rows;
}

async function findExistingCollection(user: string, restoreKey: string) {
  const result = await parents().getList<LibraryCollection>(1, 1, {
    ...options(),
    filter: pb.filter('user = {:user} && restore_key = {:restoreKey}', { user, restoreKey }),
    skipTotal: true,
  });
  return result.items[0];
}

export async function createLibraryCollection(
  user: string,
  data: CollectionMetadata,
  restoreKey: string
) {
  const check = ownerSession(user);
  const prior = await findExistingCollection(user, restoreKey);
  check();
  if (prior) return prior;
  try {
    const created = await parents().create<LibraryCollection>(
      { ...data, user, restore_key: restoreKey },
      options()
    );
    check();
    return created;
  } catch (error) {
    check();
    const existing = await findExistingCollection(user, restoreKey);
    check();
    if (!existing) throw error;
    return existing;
  }
}

export async function updateLibraryCollection(
  user: string,
  original: LibraryCollection,
  patch: Partial<CollectionMetadata>
) {
  const check = ownerSession(user);
  const latest = await getLibraryCollection(user, original.id);
  check();
  const fields = Object.keys(patch) as (keyof CollectionMetadata)[];
  if (fields.every(field => latest[field] === patch[field])) return latest;
  if (latest.updated !== original.updated)
    throw new Error('This collection changed. Reopen the editor to review the latest version.');
  const result = await parents().update<LibraryCollection>(original.id, patch, options());
  check();
  return result;
}

export async function deleteLibraryCollection(user: string, id: string) {
  const check = ownerSession(user);
  try {
    await parents().delete(id, options());
  } catch (error) {
    if ((error as { status?: number }).status !== 404) throw error;
  }
  check();
}

export async function saveLibraryMembership(user: string, changes: MembershipChange[]) {
  if (changes.length > COLLECTION_EDIT_LIMIT) throw new Error('Too many membership changes');
  const check = ownerSession(user);
  const retryUntil = Date.now() + ADD_RETRY_LIMIT_MS;
  const results = await mapWithConcurrency(changes, 4, async change => {
    const { parent, item, present } = change;
    const service = join(item.kind);
    const find = async () => {
      check();
      const result = await service.getList<MemberRecord>(1, 1, {
        ...options(),
        filter: pb.filter(`parent = {:parent} && ${item.kind} = {:id}`, { parent, id: item.id }),
        fields: 'id',
        skipTotal: true,
      });
      check();
      return result.items[0];
    };
    const add = async (): Promise<void> => {
      check();
      try {
        await service.create({ parent, [item.kind]: item.id }, options());
      } catch (error) {
        if ((error as { status?: number }).status !== 429 || Date.now() >= retryUntil) throw error;
        await new Promise(resolve => setTimeout(resolve, ADD_RETRY_MS));
        if (Date.now() >= retryUntil) throw error;
        return add();
      }
    };
    try {
      if (present) {
        // A unique index rejects repeats, and the lookup below counts them as saved.
        await add();
      } else {
        const existing = await find();
        if (existing) await service.delete(existing.id, options());
      }
      check();
      return null;
    } catch {
      try {
        return Boolean(await find()) === present ? null : change;
      } catch {
        return change;
      }
    }
  });
  check();
  return results.filter((entry): entry is MembershipChange => entry !== null);
}

export async function countCollectionMembers(user: string, id: string, signal?: AbortSignal) {
  const check = ownerSession(user);
  const filter = pb.filter('parent = {:id}', { id });
  const [projects, pages] = await Promise.all(
    (['project', 'page'] as const).map(kind =>
      join(kind).getList(1, 1, { ...options(signal), filter, fields: 'id' })
    )
  );
  check();
  return { projects: projects.totalItems, pages: pages.totalItems };
}

export async function isBookOnlyTag(
  user: string,
  tag: string,
  parent: string,
  signal: AbortSignal
) {
  const check = ownerSession(user);
  const query = { ...options(signal), fields: 'id', skipTotal: true };
  const books = await pb.collection('coloring_book_tags').getList(1, 1, {
    ...query,
    filter: pb.filter('book.user = {:user} && tag = {:tag}', { user, tag }),
  });
  check();
  if (!books.items.length) return false;
  // A zero preview on edit can mean every tagged page is already in this collection.
  if (!parent) return true;
  const pages = await pb.collection('coloring_page_tags').getList(1, 1, {
    ...query,
    filter: pb.filter('page.book.user = {:user} && tag = {:tag}', { user, tag }),
  });
  check();
  return !pages.items.length;
}

export async function previewCollectionRules(
  user: string,
  parent: string,
  project: string,
  page: string,
  signal: AbortSignal
) {
  const check = ownerSession(user);
  const result = await pb.send<{ kits: number; pages: number }>('/api/og/collection-matches', {
    ...options(signal),
    query: { parent, project, page },
  });
  check();
  return result;
}

export async function pageTagLinks(user: string, page: string, signal: AbortSignal) {
  const check = ownerSession(user);
  const result = await pb
    .collection('coloring_page_tags')
    .getFullList<{ id: string; tag: string }>({
      ...options(signal),
      filter: pb.filter('page = {:page}', { page }),
    });
  check();
  return result;
}

export async function removePageTag(user: string, id: string) {
  const check = ownerSession(user);
  await pb.collection('coloring_page_tags').delete(id, options());
  check();
}

export async function addPageTags(
  user: string,
  pages: string[],
  tags: string[],
  archiveRestore = false
) {
  const check = ownerSession(user);
  await pb.send('/api/og/page-tags', {
    ...options(),
    method: 'POST',
    body: { pages, tags, archiveRestore },
  });
  check();
}
