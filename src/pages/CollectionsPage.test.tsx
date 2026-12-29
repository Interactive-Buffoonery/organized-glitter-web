import { vi } from 'vitest';
import { expect, it, renderWithProviders, screen } from '@/test-utils';
import CollectionsPage from './CollectionsPage';

vi.mock('@/components/layout/MainLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('@/hooks/useEnabledVerticals', () => ({
  useEnabledVerticals: () => ({ diamond_painting: true, coloring_books: true }),
}));
vi.mock('@/features/collections/flags', () => ({ collectionsEnabled: () => true }));
vi.mock('@/hooks/queries/useLibraryCollections', () => ({
  useCollectionShelf: () => ({ data: { items: [], totalPages: 0 } }),
}));

it('disarms the startup timeout on direct entry even with an empty shelf', () => {
  const root = document.createElement('div');
  root.id = 'root';
  document.body.append(root);
  try {
    renderWithProviders(<CollectionsPage />);
    expect(screen.getByRole('heading', { name: 'Collections' })).toBeVisible();
    expect(root).toHaveAttribute('data-app-ready', 'true');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  } finally {
    root.remove();
  }
});
