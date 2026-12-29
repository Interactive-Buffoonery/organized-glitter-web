import type PocketBase from 'pocketbase';

export function collectionTitleFilter(
  client: PocketBase,
  kind: 'project' | 'book',
  search: string
) {
  return client.filter('title ~ {:search}', { search });
}
