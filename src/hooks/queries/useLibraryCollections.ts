import { useQuery } from '@tanstack/react-query';
import {
  countCollectionMembers,
  getLibraryCollection,
  listBookMemberships,
  listCollectionBooks,
  listCollectionShelf,
  listCollectionTargets,
  listItemCollections,
  listTargetMembership,
  type CollectionVisibility,
} from '@/services/pocketbase/libraryCollections.service';
import type { CollectionMember } from '@/features/collections/types';
import { queryFreshness } from './shared/queryUtils';

const settings = {
  ...queryFreshness('activity'),
  refetchOnMount: 'always',
  refetchOnWindowFocus: 'always',
} as const;

export function useCollectionShelf(
  user: string,
  page: number,
  search: string,
  visibility: CollectionVisibility,
  enabled = true
) {
  return useQuery({
    ...settings,
    enabled: Boolean(user) && enabled,
    queryKey: ['libraryCollections', user, 'shelf', page, search, visibility],
    queryFn: ({ signal }) => listCollectionShelf(user, page, search, visibility, signal),
  });
}

export function useLibraryCollection(user: string, id: string) {
  return useQuery({
    ...settings,
    enabled: Boolean(user && id),
    queryKey: ['libraryCollections', user, 'detail', id],
    queryFn: ({ signal }) => getLibraryCollection(user, id, signal),
  });
}

export function useCollectionMemberCount(user: string, id: string) {
  return useQuery({
    ...settings,
    enabled: Boolean(user && id),
    queryKey: ['libraryCollections', user, 'count', id],
    queryFn: ({ signal }) => countCollectionMembers(user, id, signal),
  });
}

export function useItemCollections(user: string, item: CollectionMember | null) {
  return useQuery({
    ...settings,
    enabled: Boolean(user && item),
    queryKey: ['libraryCollections', user, 'item', item],
    queryFn: ({ signal }) => {
      if (!item) throw new Error('Choose a Library item');
      return listItemCollections(user, item, signal);
    },
  });
}

export function useCollectionBooks(
  user: string,
  input: Parameters<typeof listCollectionBooks>[1],
  enabled: boolean
) {
  return useQuery({
    ...settings,
    enabled: Boolean(user) && enabled,
    queryKey: ['libraryCollections', user, 'books', input],
    queryFn: ({ signal }) => listCollectionBooks(user, input, signal),
  });
}

export function useCollectionTargets(
  user: string,
  input: Parameters<typeof listCollectionTargets>[1],
  enabled: boolean,
  memberOf?: string
) {
  return useQuery({
    ...settings,
    enabled: Boolean(user) && enabled,
    queryKey: ['libraryCollections', user, 'targets', memberOf, input],
    queryFn: ({ signal }) => listCollectionTargets(user, input, signal, memberOf),
  });
}

export function useTargetMembership(
  user: string,
  parent: string,
  kind: CollectionMember['kind'],
  ids: string[]
) {
  return useQuery({
    ...settings,
    enabled: Boolean(user && parent && ids.length),
    queryKey: ['libraryCollections', user, 'targetMembership', parent, kind, ids],
    queryFn: ({ signal }) => listTargetMembership(user, parent, kind, ids, signal),
  });
}

export function useBookMemberships(user: string, book: string | undefined) {
  return useQuery({
    ...settings,
    enabled: Boolean(user && book),
    queryKey: ['libraryCollections', user, 'bookMemberships', book],
    queryFn: ({ signal }) => {
      if (!book) throw new Error('Choose a book');
      return listBookMemberships(user, book, signal);
    },
  });
}
