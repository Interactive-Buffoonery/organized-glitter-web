import type { MembershipChange } from './libraryCollectionModel';

export function pageAdditions(
  collection: { id: string; name: string },
  pages: { id: string; title: string }[],
  memberships: { parent: string; page: string }[]
): MembershipChange[] {
  const existing = new Set(
    memberships.filter(link => link.parent === collection.id).map(link => link.page)
  );
  return pages
    .filter(page => !existing.has(page.id))
    .map(page => ({
      parent: collection.id,
      item: { kind: 'page', id: page.id },
      label: `${collection.name}, ${page.title}`,
      present: true,
    }));
}
