import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ColoringFilterProvider } from '@/contexts/ColoringFilterContext';
import { clearDeletedColoringBook } from '@/hooks/mutations/coloring/coloringMutationCache';
import { ColoringStatusChips } from './ColoringStatusChips';

const seedBooks = [
  { title: 'Forest', status: 'wishlist' },
  { title: 'Ocean', status: 'in_progress' },
  { title: 'Forest Two', status: 'in_progress' },
  { title: 'Garden', status: 'archived' },
  { title: 'Desert', status: 'archived' },
  { title: 'City', status: 'destashed' },
];
const server = vi.hoisted(() => ({ books: [] as { title: string; status: string }[] }));

// Network boundary: answers the count query from the books above.
vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: { token: '', record: null, isValid: false, onChange: vi.fn() },
    filter: (expression: string, params: Record<string, string>) =>
      expression.replace(/\{:(\w+)\}/g, (_, key) => JSON.stringify(params[key])),
    collection: () => ({
      getList: async (page: number, perPage: number, { filter }: { filter: string }) => {
        const term = filter.match(/title ~ "(\w+)"/)?.[1] ?? '';
        const matches = server.books.filter(({ title }) => title.includes(term));
        return {
          items: matches.slice((page - 1) * perPage, page * perPage),
          totalPages: Math.ceil(matches.length / perPage),
        };
      },
    }),
  },
  resolveFileUrl: vi.fn(),
}));
vi.mock('@posthog/react', () => ({ usePostHog: () => ({ capture: vi.fn() }) }));
vi.mock('@/hooks/use-mobile', () => ({
  useMobileDevice: () => ({ isMobile: false, isTablet: false }),
}));
vi.mock('@/hooks/queries/coloring/useBookPublishers', () => ({
  useBookPublishers: () => ({ data: { items: [] }, isLoading: false }),
}));
vi.mock('@/hooks/queries/coloring/useBookIllustrators', () => ({
  useBookIllustrators: () => ({ data: { items: [] }, isLoading: false }),
}));
vi.mock('@/hooks/queries/coloring/useColoringTags', () => ({
  useColoringTags: () => ({ data: [], isLoading: false }),
}));
vi.mock('@/hooks/queries/useColoringNavigationContext', () => ({
  useColoringNavigationContext: () => ({ data: null, isLoading: false, isFetching: false }),
}));
vi.mock('@/hooks/mutations/useSaveColoringNavigationContext', () => ({
  useSaveColoringNavigationContext: () => ({ mutate: vi.fn() }),
}));

function LocationSearch() {
  return <output aria-label="location">{useLocation().search}</output>;
}

const renderChips = (
  search: string,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
) =>
  render(
    <MemoryRouter initialEntries={[`/dashboard?craft=coloring${search}`]}>
      <QueryClientProvider client={client}>
        <ColoringFilterProvider user={{ id: 'example-user' }}>
          <ColoringStatusChips userId="example-user" />
          <LocationSearch />
        </ColoringFilterProvider>
      </QueryClientProvider>
    </MemoryRouter>
  );

const chip = (name: string) => screen.findByRole('button', { name });

describe('coloring status chips', () => {
  beforeEach(() => {
    server.books = [...seedBooks];
  });

  it('hides Archived and Destashed while their switches are off', async () => {
    renderChips('');
    expect(await chip('All 3')).toBeInTheDocument();
    expect(await chip('In progress 2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Archived|Destashed/ })).not.toBeInTheDocument();
  });

  it('counts both opted-in statuses and keeps the switches on through selection and reset', async () => {
    const user = userEvent.setup();
    renderChips('&includeArchived=true&includeDestashed=true');
    expect(await chip('All 6')).toHaveAttribute('aria-pressed', 'true');
    expect(await chip('Destashed 1')).toBeInTheDocument();
    await user.click(await chip('Archived 2'));

    expect(await chip('Archived 2')).toHaveAttribute('aria-pressed', 'true');
    expect(await chip('Destashed 1')).toBeInTheDocument();
    const search = new URLSearchParams(screen.getByLabelText('location').textContent ?? '');
    expect(search.get('includeArchived')).toBe('true');
    expect(search.get('includeDestashed')).toBe('true');

    await user.click(await chip('All 6'));
    expect(await chip('All 6')).toHaveAttribute('aria-pressed', 'true');
    expect(await chip('Destashed 1')).toBeInTheDocument();
  });

  it('drops the count of a deep-linked chip that falls outside All', async () => {
    renderChips('&status=archived');
    expect(await chip('All 3')).toBeInTheDocument();
    expect(await chip('Archived')).toHaveAttribute('aria-pressed', 'true');
  });

  it('toggles multiple statuses and clears them with All', async () => {
    renderChips('');
    fireEvent.click(await chip('In progress 2'));
    fireEvent.click(await chip('Wishlist 1'));
    expect(await chip('Wishlist 1')).toHaveAttribute('aria-pressed', 'true');
    expect(await chip('In progress 2')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(await chip('All 3'));
    expect(await chip('All 3')).toHaveAttribute('aria-pressed', 'true');
    expect(await chip('Wishlist 1')).toHaveAttribute('aria-pressed', 'false');
  });

  it('counts only the books that match the search', async () => {
    renderChips('&q=Forest');
    expect(await chip('All 2')).toBeInTheDocument();
    expect(await chip('Wishlist 1')).toBeInTheDocument();
    expect(await chip('In progress 1')).toBeInTheDocument();
  });

  it('counts every book in a library larger than one page of results', async () => {
    server.books = Array.from({ length: 2350 }, (_, index) => ({
      title: 'Forest',
      status: index < 1200 ? 'wishlist' : 'completed',
    }));
    renderChips('');
    expect(await chip('All 2350')).toBeInTheDocument();
    expect(await chip('Wishlist 1200')).toBeInTheDocument();
    expect(await chip('Completed 1150')).toBeInTheDocument();
  });

  it('recounts after a book is deleted', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderChips('', client);
    expect(await chip('All 3')).toBeInTheDocument();

    server.books = seedBooks.slice(1);
    await clearDeletedColoringBook(client, 'deleted-book');

    expect(await chip('All 2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Wishlist/ })).not.toBeInTheDocument();
  });
});
