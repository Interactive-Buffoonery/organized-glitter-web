import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NotesFeedFilters, NotesFeedItem } from '@/hooks/queries/useNotesFeed';
import type { MarkdownString } from '@/types/markdown';

const { useNotesFeedMock, fetchNextPageMock, refetchMock, verticalsRef } = vi.hoisted(() => ({
  useNotesFeedMock: vi.fn(),
  fetchNextPageMock: vi.fn(),
  refetchMock: vi.fn(),
  verticalsRef: {
    value: { diamond_painting: true, coloring_books: true, isLoading: false },
  },
}));

vi.mock('@/components/layout/MainLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/hooks/useAppReady', () => ({
  useAppReady: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-123' } }),
}));

vi.mock('@/hooks/useEnabledVerticals', () => ({
  useEnabledVerticals: () => verticalsRef.value,
}));

vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => false,
}));

vi.mock('@/hooks/queries/useNotesFeed', () => ({
  useNotesFeed: (filters: NotesFeedFilters, options?: { enabled?: boolean }) =>
    useNotesFeedMock(filters, options),
}));

vi.mock('@/components/notes-feed/AddNoteCTA', () => ({
  AddNoteCTA: () => <button type="button">Add note</button>,
}));

vi.mock('@/components/image/PrivateFileImage', () => ({
  PrivateFileImage: ({ src, alt, className }: { src: string; alt: string; className?: string }) => (
    <img src={src} alt={alt} className={className} data-testid="source-cover" />
  ),
}));

vi.mock('@/components/projects/ImageGallery', () => ({
  default: ({
    imageUrl,
    alt,
    previewFit,
  }: {
    imageUrl: string;
    alt: string;
    previewFit?: string;
  }) => <img src={imageUrl} alt={alt} data-testid="note-gallery" data-preview-fit={previewFit} />,
}));

import NotesFeedPage from '../NotesFeedPage';

const longProse =
  'Kitted up all 54 colors into labeled storage jars tonight and laid release paper across the bottom half of the canvas. The AB drills look way brighter in person than in the preview photo, especially the pale lilac highlights around the snow line. Starting with the bottom-left 4x4 grid tomorrow evening once the light pad finishes charging and I sort out the spare wax trays on my desk.';

const sampleItems: NotesFeedItem[] = [
  {
    id: 'diamond:stub',
    kind: 'diamond',
    content: '' as MarkdownString,
    date: '2026-05-30',
    createdAt: '2026-05-30T10:00:00.000Z',
    source: {
      id: 'proj-1',
      title: 'Midnight Conservatory',
      coverUrl: 'https://pb.example/api/files/projects/proj-1/cover.jpg',
      detailUrl: '/projects/proj-1',
    },
    craftBadgeLabel: 'Diamond Painting',
  },
  {
    id: 'diamond:n1',
    kind: 'diamond',
    content: 'Finished the lower greenhouse window.' as MarkdownString,
    date: '2026-05-28',
    createdAt: '2026-05-28T16:00:00.000Z',
    imageUrl: 'https://pb.example/api/files/progress_notes/n1/photo.jpg',
    source: {
      id: 'proj-1',
      title: 'Midnight Conservatory',
      coverUrl: 'https://pb.example/api/files/projects/proj-1/cover.jpg',
      detailUrl: '/projects/proj-1',
    },
    craftBadgeLabel: 'Diamond Painting',
  },
  {
    id: 'coloring:n2',
    kind: 'coloring',
    content: 'Blocked in the fern leaves with pine green.' as MarkdownString,
    date: '2026-05-28',
    createdAt: '2026-05-28T12:00:00.000Z',
    source: {
      id: 'book-1',
      title: 'World of Flowers',
      pageNumber: 14,
      coverUrl: 'https://pb.example/api/files/coloring_books/book-1/cover.jpg',
      detailUrl: '/coloring/book-1/pages/page-14',
    },
    craftBadgeLabel: 'Coloring Book',
  },
  {
    id: 'diamond:n3',
    kind: 'diamond',
    content: longProse as MarkdownString,
    date: '2026-04-29',
    createdAt: '2026-04-29T18:00:00.000Z',
    source: {
      id: 'proj-1',
      title: 'Midnight Conservatory',
      coverUrl: 'https://pb.example/api/files/projects/proj-1/cover.jpg',
      detailUrl: '/projects/proj-1',
    },
    craftBadgeLabel: 'Diamond Painting',
  },
];

function makeQueryResult(
  items: NotesFeedItem[],
  overrides: Partial<{
    isLoading: boolean;
    isError: boolean;
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
  }> = {}
) {
  return {
    data: {
      pages: [
        {
          page: 1,
          perPage: 30,
          totalItems: items.length,
          totalPages: overrides.hasNextPage ? 2 : 1,
          totalsAreSnapshot: false,
          items,
        },
      ],
    },
    isLoading: overrides.isLoading ?? false,
    isError: overrides.isError ?? false,
    hasNextPage: overrides.hasNextPage ?? false,
    isFetchingNextPage: overrides.isFetchingNextPage ?? false,
    fetchNextPage: fetchNextPageMock,
    refetch: refetchMock,
  };
}

function renderNotesPage() {
  return render(
    <MemoryRouter>
      <NotesFeedPage />
    </MemoryRouter>
  );
}

describe('NotesFeedPage', () => {
  beforeEach(() => {
    useNotesFeedMock.mockReset();
    fetchNextPageMock.mockReset();
    refetchMock.mockReset();
    verticalsRef.value = { diamond_painting: true, coloring_books: true, isLoading: false };

    useNotesFeedMock.mockImplementation((filters: NotesFeedFilters) => {
      const filtered = sampleItems.filter(item => {
        if (filters.craft && filters.craft !== 'all' && item.kind !== filters.craft) return false;
        if (filters.sourceId && item.source.id !== filters.sourceId) return false;
        if (filters.year && !item.date.startsWith(String(filters.year))) return false;
        if (filters.hasImage && !item.imageUrl) return false;
        return true;
      });
      return makeQueryResult(filtered);
    });
  });

  it('opens the written note from a grid photo and returns focus to that photo', async () => {
    const user = userEvent.setup();
    renderNotesPage();
    await user.click(screen.getByRole('button', { name: 'Grid' }));
    const photo = screen.getByRole('button', { name: /Open note.*Midnight Conservatory/ });
    await user.click(photo);

    const detail = within(screen.getByRole('dialog', { name: 'Midnight Conservatory' }));
    expect(detail.getByText('May 28, 2026')).toBeVisible();
    expect(detail.getByText('Finished the lower greenhouse window.')).toBeVisible();
    expect(detail.getByRole('img')).toHaveAttribute('src', sampleItems[1].imageUrl);
    await user.click(detail.getByRole('button', { name: 'Close' }));
    expect(photo).toHaveFocus();
  });

  it('loads the thumbnail instead of the original in the grid', async () => {
    const user = userEvent.setup();
    renderNotesPage();
    await user.click(screen.getByRole('button', { name: 'Grid' }));
    const tile = screen.getByRole('button', { name: /Open note.*Midnight Conservatory/ });
    expect(within(tile).getByAltText('')).toHaveAttribute(
      'src',
      `${sampleItems[1].imageUrl}?thumb=480x600f`
    );
  });

  it('renders journal thread entries with covers, every-row titles, craft+photo node shapes, and square photo tiles', () => {
    renderNotesPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Notes' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'May 2026' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'April 2026' })).toBeInTheDocument();

    // Stub row collapses to a single quiet line
    expect(screen.getByText(/logged progress on/i)).toBeInTheDocument();

    // Every non-stub row keeps its own linked title; the craft is named for screen readers only
    const projectLinks = screen.getAllByRole('link', { name: 'Midnight Conservatory' });
    expect(projectLinks.length).toBe(3);
    expect(projectLinks[0]).toHaveAttribute('href', '/projects/proj-1');
    expect(screen.getByRole('link', { name: 'World of Flowers' })).toHaveAttribute(
      'href',
      '/coloring/book-1/pages/page-14'
    );
    expect(screen.getByText('Page 14')).toBeVisible();
    for (const craft of screen.getAllByText(/^(Diamond painting|Coloring book)$/, {
      ignore: '[aria-hidden]',
    })) {
      expect(craft).toHaveClass('sr-only');
    }

    // Craft + photo node shapes on articles
    const articles = screen.getAllByRole('article');
    expect(articles[0]).toHaveAttribute('data-node-shape', 'diamond');
    expect(articles[0]).toHaveAttribute('data-node-filled', 'false');
    expect(articles[1]).toHaveAttribute('data-node-shape', 'diamond');
    expect(articles[1]).toHaveAttribute('data-node-filled', 'true');
    expect(articles[2]).toHaveAttribute('data-node-shape', 'circle');
    expect(articles[2]).toHaveAttribute('data-node-filled', 'false');

    // Same-day entries (May 28) only render one visible date label
    expect(screen.getAllByText('May 28')).toHaveLength(1);

    // Photos fill a square tile, like the coloring journal
    const gallery = screen.getByTestId('note-gallery');
    expect(gallery).toHaveAttribute('data-preview-fit', 'cover');
  });

  it('folds long notes behind an accessible Show more / Show less toggle', async () => {
    const user = userEvent.setup();
    renderNotesPage();

    const toggle = screen.getByRole('button', { name: 'Show more' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
  });

  it('separates a book and a painting with the same record ID', async () => {
    const user = userEvent.setup();
    const painting = sampleItems[1];
    const book = sampleItems[2];
    useNotesFeedMock.mockReturnValue(
      makeQueryResult([painting, { ...book, source: { ...book.source, id: painting.source.id } }])
    );
    renderNotesPage();

    await user.click(screen.getByRole('button', { name: book.source.title, pressed: false }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('article')).toHaveTextContent(book.source.title);
    await user.click(screen.getByRole('button', { name: painting.source.title, pressed: false }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('article')).toHaveTextContent(painting.source.title);
  });

  it('requests painting history with its project ID and book history with its book ID', async () => {
    const user = userEvent.setup();
    renderNotesPage();
    for (const [title, scope] of [
      ['Midnight Conservatory', { craft: 'diamond', projectId: 'proj-1' }],
      ['World of Flowers', { craft: 'coloring', sourceId: 'book-1' }],
    ] as const) {
      await user.click(screen.getByRole('button', { name: title, pressed: false }));
      await user.click(screen.getAllByRole('button', { name: 'History' })[0]);
      expect(useNotesFeedMock).toHaveBeenCalledWith(scope, undefined);
      await user.keyboard('{Escape}');
    }
  });

  it('keeps a text-only book selected when the photo filter hides its notes', async () => {
    const user = userEvent.setup();
    renderNotesPage();
    await user.click(screen.getByRole('button', { name: 'World of Flowers', pressed: false }));
    await user.click(screen.getByRole('button', { name: /^filter/i }));
    await user.click(await screen.findByRole('checkbox', { name: /with photos only/i }));
    await user.keyboard('{Escape}');

    expect(screen.getByText('No notes match these filters.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'World of Flowers', pressed: true })).toBeVisible();
  });

  it('opens the Filter popover to toggle photos-only and clears filtered empty states', async () => {
    const user = userEvent.setup();
    renderNotesPage();

    const craftGroup = screen.getByRole('group', { name: 'Filter notes by craft' });
    await user.click(within(craftGroup).getByRole('button', { name: 'Coloring pages' }));

    await user.click(screen.getByRole('button', { name: /^filter/i }));
    const photosCheckbox = await screen.findByRole('checkbox', { name: /with photos only/i });
    await user.click(photosCheckbox);

    expect(useNotesFeedMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ craft: 'coloring', hasImage: true }),
      expect.objectContaining({ enabled: true })
    );
    expect(screen.getByText('No notes match these filters.')).toBeInTheDocument();

    const emptyState = screen.getByText('No notes match these filters.').parentElement!;
    await user.click(within(emptyState).getByRole('button', { name: /clear filters/i }));

    expect(screen.getByText('Finished the lower greenhouse window.')).toBeInTheDocument();
  });

  it('shows the true empty state when there are no notes and no active filters', () => {
    useNotesFeedMock.mockReturnValue(makeQueryResult([]));
    renderNotesPage();

    expect(screen.getByText('No progress notes yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /browse your library/i })).toHaveAttribute(
      'href',
      '/dashboard'
    );
  });

  it('fetches the next page when Load more notes is clicked', async () => {
    const user = userEvent.setup();
    useNotesFeedMock.mockReturnValue(makeQueryResult(sampleItems, { hasNextPage: true }));
    renderNotesPage();

    await user.click(screen.getByRole('button', { name: 'Load more notes' }));

    expect(fetchNextPageMock).toHaveBeenCalledTimes(1);
  });

  it.each(['<p></p>', '<p><br></p>', '<p>Fake local progress note for app testing.</p>'])(
    'treats HTML-only notes with no photo as stubs consistently with MarkdownContent: %s',
    htmlContent => {
      useNotesFeedMock.mockReturnValue(
        makeQueryResult([
          {
            id: 'diamond:html-only',
            kind: 'diamond',
            content: htmlContent as MarkdownString,
            date: '2026-05-30',
            createdAt: '2026-05-30T10:00:00.000Z',
            source: {
              id: 'proj-1',
              title: 'Midnight Conservatory',
              detailUrl: '/projects/proj-1',
            },
            craftBadgeLabel: 'Diamond Painting',
          },
        ])
      );

      renderNotesPage();

      expect(screen.getByText(/logged progress on/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Midnight Conservatory' })).toHaveAttribute(
        'href',
        '/projects/proj-1'
      );
    }
  );

  it('renders photo-only layout without a blank text column when a photo note has stripped HTML content', () => {
    useNotesFeedMock.mockReturnValue(
      makeQueryResult([
        {
          id: 'diamond:photo-html',
          kind: 'diamond',
          content: '<p>Fake local progress note for app testing.</p>' as MarkdownString,
          date: '2026-05-30',
          createdAt: '2026-05-30T10:00:00.000Z',
          imageUrl: 'https://pb.example/api/files/progress_notes/p1/photo.jpg',
          source: {
            id: 'proj-1',
            title: 'Midnight Conservatory',
            detailUrl: '/projects/proj-1',
          },
          craftBadgeLabel: 'Diamond Painting',
        },
      ])
    );

    renderNotesPage();

    expect(screen.queryByText(/logged progress on/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('note-gallery')).toBeInTheDocument();
    expect(screen.queryByText(/Fake local progress note/)).not.toBeInTheDocument();
  });
});
