import { ClientResponseError } from 'pocketbase';
import { pb } from '@/lib/pocketbase';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { SessionChangedError } from '@/services/auth/sessionRecovery';
import type { CollectionResponses } from '@/types/pocketbase.types';
import { ErrorHandler } from './base/ErrorHandler';
import { requireUserId } from './base/requireUserId';

export function bookNameResolver<T extends 'book_publishers' | 'book_illustrators'>(collection: T) {
  // Share a pending lookup and write in this tab. Completed records are never cached.
  const pending = new Map<string, Promise<CollectionResponses[T]>>();

  return async (data: { name: string; website_url?: string }, expectedUserId?: string) => {
    const user = requireUserId(expectedUserId);
    const session = captureSessionIdentity();
    const name = data.name.trim();
    const key = JSON.stringify([user, session.generation, session.epoch, name]);
    const existing = pending.get(key);
    if (existing) return existing;

    async function findOrCreate() {
      const records = pb.collection(collection);
      let match: CollectionResponses[T] | undefined;
      try {
        match = await records.getFirstListItem(
          pb.filter('user = {:user} && name = {:name}', { user, name })
        );
      } catch (error) {
        const missing = error instanceof ClientResponseError && error.status === 404;
        if (!missing && !(ErrorHandler.isPocketBaseError(error) && error.type === 'not_found')) {
          throw ErrorHandler.handleError(error, collection);
        }
      }
      requireUserId(user);
      if (!isCurrentSessionIdentity(session)) throw new SessionChangedError();
      if (match) return match;

      const created = await ErrorHandler.handleAsync(
        () => records.create({ ...data, name, user }),
        collection
      );
      if (!isCurrentSessionIdentity(session)) throw new SessionChangedError();
      return created;
    }

    const request = findOrCreate();
    pending.set(key, request);
    try {
      return await request;
    } finally {
      pending.delete(key);
    }
  };
}
