import { drillLists } from '@/lib/drillLists';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';

const groups: {
  craft: 'diamond' | 'coloring';
  title: string;
  items: { label: string; href: string }[];
}[] = [
  {
    craft: 'diamond',
    title: 'Diamond painting',
    items: [
      { label: 'Companies', href: '/options/companies' },
      { label: 'Artists', href: '/options/artists' },
      ...drillLists,
    ],
  },
  {
    craft: 'coloring',
    title: 'Coloring',
    items: [
      { label: 'Publishers', href: '/options/publishers' },
      { label: 'Illustrators', href: '/options/illustrators' },
      { label: 'Coloring mediums', href: '/options/coloring-mediums' },
    ],
  },
];

const tags = { label: 'Tags', href: '/options/tags' };

export function useManageListGroups() {
  const { user } = useAuth();
  const { diamond_painting, coloring_books, isLoading } = useEnabledVerticals(user?.id);
  const visibleGroups = groups
    .filter(group => (group.craft === 'diamond' ? diamond_painting : coloring_books))
    .map(({ title, items }) => ({ title, items: [...items] }));
  const [firstGroup] = visibleGroups;
  if (visibleGroups.length === 1 && firstGroup) {
    firstGroup.items.push(tags);
  } else if (visibleGroups.length === 2) {
    visibleGroups.push({ title: 'All crafts', items: [tags] });
  }
  return { groups: visibleGroups, isLoading };
}
