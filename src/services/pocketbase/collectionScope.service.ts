import { pb } from '@/lib/pocketbase';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { requireUserId } from './base/requireUserId';
import type { CraftCollection } from '@/features/collections/types';
import { maxCollectionSelection } from '@/features/collections/libraryCollectionModel';

export async function resolveCollections(user: string, ids: string[], signal: AbortSignal) {
  requireUserId(user);
  const session = captureSessionIdentity();
  if (ids.length > maxCollectionSelection || ids.some(id => !/^[a-zA-Z0-9]{15}$/.test(id))) {
    throw new Error('Invalid collection selection');
  }
  if (!ids.length) return [];
  const selected = ids.map(id => pb.filter('id = {:id}', { id })).join(' || ');
  const { items } = await pb
    .collection('craft_collections')
    .getList<CraftCollection>(1, ids.length, {
      filter: pb.filter('user = {:user}', { user }) + ' && (' + selected + ')',
      skipTotal: true,
      signal,
    });
  if (
    !isCurrentSessionIdentity(session) ||
    items.some(item => item.user !== user || !ids.includes(item.id))
  ) {
    throw new Error('Collection unavailable');
  }
  return items;
}
