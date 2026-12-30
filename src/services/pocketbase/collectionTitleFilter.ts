import type PocketBase from 'pocketbase';

export function collectionTitleFilter(
  client: PocketBase,
  kind: 'project' | 'book',
  search: string
) {
  const tags =
    kind === 'project'
      ? 'project_tags_via_project.tag.name ?~ {:search}'
      : 'coloring_book_tags_via_book.tag.name ?~ {:search} || coloring_pages_via_book.coloring_page_tags_via_page.tag.name ?~ {:search}';
  return client.filter(`(title ~ {:search} || ${tags})`, { search });
}
