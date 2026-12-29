import type PocketBase from 'pocketbase';

export function collectionTitleFilter(
  client: PocketBase,
  kind: 'project' | 'book',
  search: string
) {
  const tags = kind === 'project' ? 'project_tags_via_project' : 'coloring_book_tags_via_book';
  return client.filter(`(title ~ {:search} || ${tags}.tag.name ?~ {:search})`, { search });
}
