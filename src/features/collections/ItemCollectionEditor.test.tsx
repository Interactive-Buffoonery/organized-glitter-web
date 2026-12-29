import {
  createTestQueryClient,
  expect,
  it,
  renderWithProviders,
  screen,
  userEvent,
} from '@/test-utils';
import ItemCollectionEditor, { BookCollectionEditor } from './ItemCollectionEditor';

// An empty user keeps the real queries on their seeded cache entries.
const user = '';
const pages = [
  { kind: 'page', id: 'a', title: 'Page 1', subtitle: 'Forest', pageNumber: 1 },
  { kind: 'page', id: 'b', title: 'Fox', subtitle: 'Forest, Page 4', pageNumber: 4 },
];

it('stages only the missing page when a partially filled collection is checked', async () => {
  const client = createTestQueryClient();
  client.setQueryData(
    ['libraryCollections', user, 'shelf', 1, '', { kits: true, pages: false, history: false }],
    {
      totalPages: 1,
      items: [{ id: 'cozy', name: 'Cozy', covers: [], pageCount: 1, projectCount: 0 }],
    }
  );
  client.setQueryData(
    ['libraryCollections', user, 'bookMemberships', 'book'],
    [{ parent: 'cozy', page: 'a' }]
  );
  renderWithProviders(
    <ItemCollectionEditor user={user} selection={{ bookId: 'book', pages }} onClose={() => {}} />,
    { queryClient: client }
  );

  const checkbox = screen.getByRole('checkbox', { name: /Cozy/ });
  expect(checkbox).toBePartiallyChecked();
  expect(screen.getByText('1 of 2 already added')).toBeVisible();
  await userEvent.click(checkbox);
  expect(checkbox).toBeChecked();
  expect(screen.getByRole('button', { name: 'Add 1 page' })).toBeEnabled();
});

it('lets a reader check pages by number with the book title shown once', async () => {
  const client = createTestQueryClient();
  client.setQueryData(
    [
      'libraryCollections',
      user,
      'targets',
      undefined,
      { kind: 'page', page: 1, bookId: 'book', search: '', history: true },
    ],
    { totalPages: 1, items: pages }
  );
  renderWithProviders(
    <BookCollectionEditor user={user} book={{ id: 'book', title: 'Forest' }} onClose={() => {}} />,
    { queryClient: client }
  );

  const page = screen.getByRole('checkbox', { name: /Page 4/ });
  await userEvent.click(page);
  expect(page).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Page 1' })).not.toBeChecked();
  expect(screen.getAllByText(/Forest/)).toHaveLength(1);
  expect(screen.getByText('1 selected')).toBeVisible();
});
