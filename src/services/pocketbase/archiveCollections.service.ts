import { pb } from '@/lib/pocketbase';
import { getCurrentUser } from '@/services/auth';
import type { CollectionMember, CraftCollection } from '@/features/collections/types';
import type { ArchiveCollection } from '@/features/import-export/archive/types';

const parents = 'craft_collections';
const projectJoins = 'craft_collection_projects';
const pageJoins = 'craft_collection_pages';
const parentFields = 'id,user,name,description,start_day,end_day,restore_key,updated';

type CollectionRow = CraftCollection & { updated: string };
type ProjectJoin = { id: string; parent: string; project: string };
type PageJoin = { id: string; parent: string; page: string };

function requireOwner(userId: string) {
  const user = getCurrentUser();
  if (!user?.verified || user.id !== userId) {
    throw new Error('Sign in with a verified account to back up or restore collections.');
  }
}

function memberFilter(userId: string, targetOwner: string, parent?: string) {
  return pb.filter(
    `parent.user = {:user} && ${targetOwner} = {:user}${parent ? ' && parent = {:parent}' : ''}`,
    { user: userId, parent }
  );
}

function listProjects(userId: string, parent?: string) {
  return pb.collection(projectJoins).getFullList<ProjectJoin>({
    filter: memberFilter(userId, 'project.user', parent),
    fields: 'id,parent,project',
    sort: 'id',
    requestKey: null,
  });
}

function listPages(userId: string, parent?: string) {
  return pb.collection(pageJoins).getFullList<PageJoin>({
    filter: memberFilter(userId, 'page.book.user', parent),
    fields: 'id,parent,page',
    sort: 'id',
    requestKey: null,
  });
}

export const ArchiveCollectionsService = {
  async assertRestoreAvailable(userId: string, signal?: AbortSignal): Promise<void> {
    requireOwner(userId);
    try {
      await Promise.all([
        pb.collection(parents).getList(1, 1, {
          filter: pb.filter('user = {:user}', { user: userId }),
          fields: 'restore_key',
          requestKey: null,
          signal,
        }),
        pb.collection(projectJoins).getList(1, 1, {
          filter: memberFilter(userId, 'project.user'),
          fields: 'project',
          requestKey: null,
          signal,
        }),
        pb.collection(pageJoins).getList(1, 1, {
          filter: memberFilter(userId, 'page.book.user'),
          fields: 'page',
          requestKey: null,
          signal,
        }),
      ]);
    } catch (cause) {
      throw new Error(
        'Could not confirm that this server can restore version 6 backups with collections. Try again on the current web app.',
        { cause }
      );
    }
    requireOwner(userId);
  },

  async listForExport(
    userId: string
  ): Promise<Array<CollectionRow & Pick<ArchiveCollection, 'memberRefs'>>> {
    requireOwner(userId);
    const [rows, projects, pages] = await Promise.all([
      pb.collection(parents).getFullList<CollectionRow>({
        filter: pb.filter('user = {:user}', { user: userId }),
        fields: parentFields,
        sort: 'id',
        requestKey: null,
      }),
      listProjects(userId),
      listPages(userId),
    ]);
    requireOwner(userId);

    const byParent = new Map(rows.map(row => [row.id, [] as ArchiveCollection['memberRefs']]));
    for (const { parent, project } of projects) {
      const refs = byParent.get(parent);
      if (!refs) throw new Error('Collection membership changed during archive export. Try again.');
      refs.push(`project:${project}`);
    }
    for (const { parent, page } of pages) {
      const refs = byParent.get(parent);
      if (!refs) throw new Error('Collection membership changed during archive export. Try again.');
      refs.push(`coloring-page:${page}`);
    }
    return rows.map(row => ({ ...row, memberRefs: byParent.get(row.id)!.sort() }));
  },

  async findByRestoreKey(userId: string, restoreKey: string): Promise<CollectionRow | undefined> {
    requireOwner(userId);
    const { items } = await pb.collection(parents).getList<CollectionRow>(1, 2, {
      filter: pb.filter('user = {:user} && restore_key = {:key}', {
        user: userId,
        key: restoreKey,
      }),
      fields: parentFields,
      requestKey: null,
    });
    requireOwner(userId);
    if (items.length > 1) throw new Error('Multiple collections have the same restore key.');
    const row = items[0];
    if (row && (!row.id || row.user !== userId || row.restore_key !== restoreKey)) {
      throw new Error('The server returned an unexpected collection identity.');
    }
    return row;
  },

  async create(userId: string, collection: ArchiveCollection): Promise<CollectionRow> {
    requireOwner(userId);
    const { restore_key, name, description, start_day, end_day } = collection;
    const row = await pb
      .collection(parents)
      .create<CollectionRow>(
        { user: userId, restore_key, name, description, start_day, end_day },
        { fields: parentFields, requestKey: null }
      );
    requireOwner(userId);
    if (row.user !== userId || row.restore_key !== restore_key || !row.id) {
      throw new Error('The server returned an unexpected collection identity.');
    }
    return row;
  },

  async listMembers(userId: string, parent: string): Promise<CollectionMember[]> {
    requireOwner(userId);
    const [projects, pages] = await Promise.all([
      listProjects(userId, parent),
      listPages(userId, parent),
    ]);
    requireOwner(userId);
    return [
      ...projects.map(row => ({ kind: 'project' as const, id: row.project })),
      ...pages.map(row => ({ kind: 'page' as const, id: row.page })),
    ];
  },

  async ensureMember(
    userId: string,
    parent: string,
    member: CollectionMember,
    assertSession: () => void
  ): Promise<boolean> {
    assertSession();
    requireOwner(userId);
    const target = member.kind;
    const joins = pb.collection(target === 'project' ? projectJoins : pageJoins);
    try {
      await joins.create({ parent, [target]: member.id }, { requestKey: null });
      assertSession();
      requireOwner(userId);
      return true;
    } catch (error) {
      assertSession();
      requireOwner(userId);
      // A concurrent write or lost response can leave the unique pair in place.
      const { items } = await joins.getList(1, 1, {
        filter: pb.filter(`parent = {:parent} && ${target} = {:id}`, { parent, id: member.id }),
        fields: 'id',
        requestKey: null,
      });
      assertSession();
      requireOwner(userId);
      if (!items.length) throw error;
      return false;
    }
  },
};
