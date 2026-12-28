import { installPointerAndScrollStubs } from '@/test-utils/pointerAndScroll';
import '@testing-library/jest-dom/vitest';
import { act, within } from '@testing-library/react';
import './mockMainLayout';
import { vi } from 'vitest';
import {
  beforeEach,
  createTestQueryClient,
  describe,
  expect,
  it,
  renderWithProviders,
  userEvent,
  waitFor,
} from '@/test-utils';
import { openControlledPopup, pasteIntoField } from '@/test-utils/scopedInteractions';
import { queryKeys } from '@/hooks/queries/queryKeys';

const {
  navigateMock,
  useParamsMock,
  updateBookMutateAsync,
  notifyMock,
  loggerErrorMock,
  bookState,
  coverUrlMock,
  refetchBookMock,
} = vi.hoisted(() => ({
  navigateMock: vi.fn(),
  useParamsMock: vi.fn(() => ({ id: 'book-123' })),
  updateBookMutateAsync: vi.fn(),
  notifyMock: vi.fn(),
  loggerErrorMock: vi.fn(),
  coverUrlMock: vi.fn(() => ''),
  refetchBookMock: vi.fn(),
  bookState: {
    data: {
      id: 'book-123',
      userId: 'user-123',
      title: 'Worlds of Wonder',
      series: '',
      theme: '',
      isbn: '',
      coverImage: '',
      isMystery: false,
      status: 'purchased',
      totalPages: 100,
      tags: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    isLoading: false,
  },
}));

vi.mock('react-router-dom', async importOriginal => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigateMock,
  useParams: () => useParamsMock(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-123' } }),
}));

vi.mock('@/hooks/queries/coloring/useColoringBook', () => ({
  useColoringBook: () => ({ ...bookState, refetch: refetchBookMock }),
}));

vi.mock('@/hooks/queries/coloring/useBookPublishers', () => ({
  useBookPublishers: () => ({ data: { items: [{ id: 'pub-1', name: 'Penguin' }] } }),
}));

vi.mock('@/hooks/queries/coloring/useBookIllustrators', () => ({
  useBookIllustrators: () => ({ data: { items: [{ id: 'ill-1', name: 'Jeremy Mariez' }] } }),
}));

vi.mock('@/hooks/mutations/coloring/useUpdateColoringBook', () => ({
  useUpdateColoringBook: () => ({
    mutateAsync: updateBookMutateAsync,
    isPending: false,
  }),
}));

vi.mock('@/hooks/mutations/coloring/useCreateBookPublisher', () => ({
  useCreateBookPublisher: () => ({
    mutateAsync: vi.fn(),
  }),
}));

vi.mock('@/hooks/mutations/coloring/useCreateBookIllustrator', () => ({
  useCreateBookIllustrator: () => ({
    mutateAsync: vi.fn(),
  }),
}));

vi.mock('@/services/pocketbase/coloring.service', () => ({
  ColoringService: {
    getCoverImageUrl: coverUrlMock,
  },
}));

vi.mock('@/services/pocketbase/coloringTags.service', () => ({
  ColoringTagService: {
    listColoringTags: async () => ({
      status: 'success',
      data: [],
    }),
    createColoringTag: async () => ({ status: 'success', data: null }),
  },
}));

vi.mock('@/lib/notifications', () => ({
  notify: notifyMock,
}));

vi.mock('@/utils/logger', () => ({
  createLogger: () => ({
    log: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: loggerErrorMock,
    debug: vi.fn(),
    secureInfo: vi.fn(),
    criticalError: vi.fn(),
    group: vi.fn(),
    groupEnd: vi.fn(),
    groupCollapsed: vi.fn(),
    table: vi.fn(),
  }),
}));

import EditColoringBook from '../EditColoringBook';

describe('EditColoringBook page', () => {
  const initialBook = bookState.data;

  beforeEach(() => {
    navigateMock.mockReset();
    useParamsMock.mockReset().mockReturnValue({ id: 'book-123' });
    installPointerAndScrollStubs();
    updateBookMutateAsync.mockReset().mockResolvedValue({ book: { id: 'book-123' } });
    notifyMock.mockReset();
    loggerErrorMock.mockReset();
    coverUrlMock.mockReset().mockReturnValue('');
    refetchBookMock.mockReset();
    bookState.data = initialBook;
    bookState.isLoading = false;
  });

  const populatedBook = () => ({
    ...bookState.data,
    publisherId: 'pub-1',
    illustratorId: 'ill-1',
    series: 'Worlds',
    theme: 'Fantasy',
    isbn: '9781234567890',
    publicationYear: 2024,
    edition: 'First',
    language: 'english',
    sourceUrl: 'https://example.com/book',
    datePurchased: '2026-01-02',
    dateReceived: '2026-01-03',
    dateStarted: '2026-01-04',
    dateCompleted: '2026-01-05',
    bookFormat: 'paperback',
    notes: 'Keep this note',
  });
  const unchangedPatch = {
    title: 'Worlds of Wonder',
    status: 'purchased',
    is_mystery: false,
    series: 'Worlds',
    theme: 'Fantasy',
    isbn: '9781234567890',
    publication_year: 2024,
    edition: 'First',
    source_url: 'https://example.com/book',
    date_purchased: '2026-01-02',
    date_received: '2026-01-03',
    date_started: '2026-01-04',
    date_completed: '2026-01-05',
    notes: 'Keep this note',
    book_format: 'paperback',
    language: 'english',
    publisher: 'pub-1',
    illustrator: 'ill-1',
  };

  async function expectSingleUpdate(patch: Record<string, unknown>) {
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/coloring/book-123'));
    expect(updateBookMutateAsync).toHaveBeenCalledTimes(1);
    expect(updateBookMutateAsync.mock.calls[0][0]).toStrictEqual({
      bookId: 'book-123',
      patch: { ...patch, cover_image: undefined },
      tagIds: undefined,
      expectedRevision: 0,
      onConfirmedSave: expect.any(Function),
    });
  }

  it('preserves metadata and omits unchanged page totals when saving a title edit', async () => {
    bookState.data = populatedBook();
    const user = userEvent.setup();
    const view = renderWithProviders(<EditColoringBook />);
    const form = within(view.container);

    await user.clear(form.getByLabelText(/Title/));
    await pasteIntoField(user, form.getByLabelText(/Title/), 'Updated Worlds');
    await user.click(form.getByRole('button', { name: 'Save changes' }));

    await expectSingleUpdate({ ...unchangedPatch, title: 'Updated Worlds' });
  });

  it('clears an existing cover image when the user removes it', async () => {
    const user = userEvent.setup();
    bookState.data = {
      ...bookState.data,
      coverImage: 'cover.jpg',
    };
    coverUrlMock.mockReturnValue('https://example.com/cover.jpg');

    const view = renderWithProviders(<EditColoringBook />);
    const form = within(view.container);

    await user.click(form.getByRole('button', { name: 'Remove cover image' }));
    await user.click(form.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateBookMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          patch: expect.objectContaining({
            cover_image: '',
          }),
        })
      );
    });
  });

  it.each([
    {
      group: 'text fields',
      fields: [
        ['Series', 'Worlds'],
        ['Theme', 'Fantasy'],
        ['ISBN', '9781234567890'],
        ['Publication year', 2024],
        ['Edition', 'First'],
        ['Source URL', 'https://example.com/book'],
        ['Notes', 'Keep this note'],
      ],
      selections: [],
      cleared: {
        series: '',
        theme: '',
        isbn: '',
        publication_year: 0,
        edition: '',
        source_url: '',
        notes: '',
      },
    },
    {
      group: 'date fields',
      fields: [
        ['Purchased', '2026-01-02'],
        ['Received', '2026-01-03'],
        ['Started', '2026-01-04'],
        ['Completed', '2026-01-05'],
      ],
      selections: [],
      cleared: {
        date_purchased: '',
        date_received: '',
        date_started: '',
        date_completed: '',
      },
    },
    {
      group: 'dropdown selections',
      fields: [],
      selections: [
        ['Format', 'Softcover', 'No format'],
        ['Publisher', 'Penguin', 'No publisher'],
        ['Illustrator', 'Jeremy Mariez', 'No illustrator'],
        ['Language', 'English', 'No language'],
      ],
      cleared: { book_format: '', publisher: '', illustrator: '', language: '' },
    },
  ] as const)(
    'saves explicit clears for $group and preserves other metadata',
    async ({ fields, selections, cleared }) => {
      bookState.data = populatedBook();
      const user = userEvent.setup();
      const view = renderWithProviders(<EditColoringBook />);
      const form = within(view.container);

      for (const [label, currentValue] of fields) {
        const field = form.getByLabelText(label, { exact: true });
        expect(field).toHaveValue(currentValue);
        await user.clear(field);
      }
      for (const [label, currentText, option] of selections) {
        const trigger = form.getByRole('combobox', { name: label, exact: true });
        expect(trigger).toHaveTextContent(currentText);
        const options = await openControlledPopup(user, trigger);
        await user.click(options.getByRole('option', { name: option, exact: true }));
      }
      await user.click(form.getByRole('button', { name: 'Save changes' }));

      await expectSingleUpdate({ ...unchangedPatch, ...cleared });
    }
  );

  it('does not carry a late recovery revision into a different book', async () => {
    const user = userEvent.setup();
    let releaseRefetch!: (result: unknown) => void;
    refetchBookMock.mockReturnValue(
      new Promise(resolve => {
        releaseRefetch = resolve;
      })
    );
    updateBookMutateAsync.mockRejectedValueOnce({ status: 409 });
    const view = renderWithProviders(<EditColoringBook />);
    const form = within(view.container);

    await user.click(form.getByRole('button', { name: 'Save changes' }));
    bookState.data = { ...bookState.data, title: 'Newer book', revision: 7 };
    view.rerender(<EditColoringBook />);
    await user.click(form.getByRole('button', { name: 'Keep editing my draft' }));
    useParamsMock.mockReturnValue({ id: 'book-456' });
    bookState.data = { ...bookState.data, id: 'book-456', title: 'Second book', revision: 0 };
    view.rerender(<EditColoringBook />);
    releaseRefetch({ isError: false, data: { id: 'book-123', userId: 'user-123', revision: 7 } });

    await waitFor(() => expect(form.getByLabelText(/Title/)).toHaveValue('Second book'));
    await user.click(form.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(updateBookMutateAsync).toHaveBeenCalledTimes(2));
    expect(updateBookMutateAsync.mock.calls[1][0]).toMatchObject({
      bookId: 'book-456',
      expectedRevision: 0,
    });
  });

  it('opens the saved book while the refresh is still loading', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    const invalidate = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockReturnValue(new Promise(() => {}));
    const view = renderWithProviders(<EditColoringBook />, { queryClient });

    await user.click(within(view.container).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/coloring/book-123'));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.coloring.books.all });
  });

  it('refreshes the page list before opening a book whose page count changed', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    const refresh = Promise.withResolvers<void>();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockReturnValue(refresh.promise);
    const view = renderWithProviders(<EditColoringBook />, { queryClient });
    const form = within(view.container);

    await user.clear(form.getByLabelText('Pages *'));
    await user.type(form.getByLabelText('Pages *'), '90');
    await user.click(form.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.coloring.pages.all })
    );
    await act(async () => {});
    expect(navigateMock).not.toHaveBeenCalled();

    refresh.resolve();
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/coloring/book-123'));
  });

  it('still navigates when post-update cache invalidation fails', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    const cacheError = new Error('cache failed');
    vi.spyOn(queryClient, 'invalidateQueries').mockRejectedValue(cacheError);

    const view = renderWithProviders(<EditColoringBook />, { queryClient });
    const form = within(view.container);

    await user.click(form.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateBookMutateAsync).toHaveBeenCalledTimes(1);
      expect(notifyMock).not.toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          title: 'Could not update coloring book',
        })
      );
      expect(loggerErrorMock).toHaveBeenCalledWith(
        'Post-update coloring book cache invalidation failed',
        expect.objectContaining({
          index: expect.any(Number),
          reason: cacheError,
        })
      );
      expect(navigateMock).toHaveBeenCalledWith('/coloring/book-123');
    });
  });

  it('warns and still navigates when tag sync fails after the book updates', async () => {
    const user = userEvent.setup();
    updateBookMutateAsync.mockResolvedValue({
      book: { id: 'book-123' },
      tagSyncError: new Error('boom'),
    });

    const view = renderWithProviders(<EditColoringBook />);
    const form = within(view.container);

    await user.click(form.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateBookMutateAsync).toHaveBeenCalledTimes(1);
      expect(notifyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'warning',
          title: "Coloring book updated, but tags didn't save",
        })
      );
      expect(navigateMock).toHaveBeenCalledWith('/coloring/book-123');
    });
  });
});
