import type { ComponentProps } from 'react';
import { onTestFinished } from 'vitest';
import { AuthContext } from '@/contexts/AuthContext';
import EditTagDialog from '../EditTagDialog';
import {
  createTestQueryClient,
  waitFor,
  afterEach,
  expect,
  it,
  renderWithProviders,
  screen,
  userEvent,
  vi,
} from '@/test-utils';
// pb-boundary-ignore: stubs the client so the test covers the real service code
import { pb } from '@/lib/pocketbase';
import { signInForTest, clearTestSession } from '@/services/auth/__tests__/testSession';
import { InlineTagManager } from '../InlineTagManager';

afterEach(() => {
  vi.restoreAllMocks();
  clearTestSession();
});

async function addThenRemoveFox() {
  // cmdk scrolls the selected option when reopening the menu, which jsdom cannot do.
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
    onTestFinished(() => {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    });
  }
  signInForTest('owner');
  const queryClient = createTestQueryClient();
  const tag = { id: 'fox', name: 'Fox', slug: 'fox', color: '#123456', user: 'owner' };
  // Control the order of the first PocketBase create and the removal lookup.
  const first = Promise.withResolvers<void>();
  const removal = Promise.withResolvers<{ items: never[] }>();
  let creates = 0;
  let removalStarted = false;
  vi.spyOn(pb, 'send').mockImplementation(async (path, options) => {
    if (options?.method === 'POST') return ++creates === 1 ? first.promise : { id: 'link' };
    if (creates && path.endsWith('/project_tags/records') && !removalStarted) {
      removalStarted = true;
      return removal.promise;
    }
    if (path.endsWith('/records')) {
      const items = path.endsWith('/tags/records') ? [tag] : [];
      return { items, page: 1, perPage: 200, totalItems: items.length, totalPages: 1 };
    }
    return { user: 'owner' };
  });
  const user = userEvent.setup();
  renderWithProviders(<InlineTagManager projectId="kit" />, { queryClient });
  const add = async () => {
    await user.click(screen.getByRole('button', { name: 'Add tag' }));
    await user.click(await screen.findByRole('option', { name: 'Fox' }));
  };
  await add();
  await waitFor(() => expect(creates).toBe(1));
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Remove Fox tag' }));
  await waitFor(() => expect(removalStarted).toBe(true));
  return { first, removal, queryClient, user, add, createCount: () => creates };
}

it.each(['add', 'remove'])('drops Fox when both changes fail, %s first', async firstFailure => {
  const { first, removal, queryClient } = await addThenRemoveFox();
  const [early, late] = firstFailure === 'add' ? [first, removal] : [removal, first];
  early.reject(new Error('First failure'));
  await waitFor(() => expect(queryClient.isMutating()).toBe(1));
  late.reject(new Error('Second failure'));
  await waitFor(() => expect(queryClient.isMutating()).toBe(0));
  expect(screen.queryByRole('button', { name: 'Remove Fox tag' })).toBeNull();
});

it('keeps a newer tag search open when a previous add settles', async () => {
  const { first, removal, queryClient, user } = await addThenRemoveFox();
  removal.resolve({ items: [] });
  const trigger = screen.getByRole('button', { name: 'Add tag' });
  await waitFor(() => expect(trigger).toBeEnabled());
  await user.click(trigger);
  await user.type(screen.getByPlaceholderText('Search or create tags...'), 'Owl');
  first.resolve();
  await waitFor(() => expect(queryClient.isMutating()).toBe(0));
  expect(screen.getByPlaceholderText('Search or create tags...')).toHaveValue('Owl');
});

it('keeps the trigger disabled while a newer removal is pending', async () => {
  const { first, removal, queryClient } = await addThenRemoveFox();
  first.resolve();
  await waitFor(() => expect(queryClient.isMutating()).toBe(1));
  const trigger = screen.getByRole('button', { name: 'Add tag' });
  expect(trigger).toBeDisabled();
  removal.resolve({ items: [] });
  await waitFor(() => expect(trigger).toBeEnabled());
});

it('keeps a successful re-add when the original add fails late', async () => {
  const { first, removal, queryClient, add, createCount } = await addThenRemoveFox();
  removal.resolve({ items: [] });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add tag' })).toBeEnabled());
  await add();
  await waitFor(() => expect(createCount()).toBe(2));
  await waitFor(() => expect(queryClient.isMutating()).toBe(1));
  first.reject(new Error('First create failed'));
  await waitFor(() => expect(queryClient.isMutating()).toBe(0));
  expect(screen.getByRole('button', { name: 'Remove Fox tag' })).toBeVisible();
});

it('restores only the failed removal when another tag was removed meanwhile', async () => {
  signInForTest('owner');
  const tags = ['Fox', 'Owl'].map(name => ({
    name,
    id: name,
    slug: name,
    color: '#123456',
    userId: 'owner',
    createdAt: '',
    updatedAt: '',
  }));
  // Hold the first PocketBase delete until the second succeeds.
  const first = Promise.withResolvers<boolean>();
  const second = Promise.withResolvers<void>();
  const links = ['fox', 'owl'];
  vi.spyOn(pb, 'send').mockImplementation(async (path, options) => {
    if (options?.method === 'DELETE') {
      if (path.endsWith('/fox')) return first.promise;
      second.resolve();
      return true;
    }
    if (path.endsWith('/records'))
      return { items: [{ id: links.shift() }], totalItems: 1, totalPages: 1, page: 1, perPage: 1 };
    return { user: 'owner' };
  });
  const user = userEvent.setup();
  renderWithProviders(<InlineTagManager initialTags={tags} projectId="kit" />);
  for (const tag of tags)
    await user.click(screen.getByRole('button', { name: 'Remove ' + tag.name + ' tag' }));
  await second.promise;
  first.reject(new Error('Delete failed'));
  expect(await screen.findByText('Fox')).toBeVisible();
  expect(screen.queryByText('Owl')).toBeNull();
});

it('restores the tag when an immediate removal is cancelled', async () => {
  signInForTest('owner');
  const tag = {
    id: 'fox',
    name: 'Fox',
    slug: 'fox',
    color: '#123456',
    userId: 'owner',
    createdAt: '',
    updatedAt: '',
  };
  // Cancel PocketBase's delete after it has confirmed ownership and found the link.
  vi.spyOn(pb, 'send').mockImplementation(async (path, options) => {
    if (options?.method === 'DELETE') throw new DOMException('Cancelled', 'AbortError');
    if (path.endsWith('/records'))
      return { items: [{ id: 'link' }], totalItems: 1, totalPages: 1, page: 1, perPage: 1 };
    return { user: 'owner' };
  });
  const user = userEvent.setup();
  renderWithProviders(<InlineTagManager initialTags={[tag]} projectId="kit" />);
  await user.click(screen.getByRole('button', { name: 'Remove Fox tag' }));
  await vi.waitFor(() => expect(screen.getByRole('button', { name: /Add tag/ })).toBeEnabled());
  expect(screen.getByRole('button', { name: 'Remove Fox tag' })).toBeVisible();
});

it('preserves a concurrent diamond tag rename when saving only the color', async () => {
  signInForTest('owner');
  const auth = { user: { id: 'owner' } } as ComponentProps<typeof AuthContext.Provider>['value'];
  const tag = {
    name: 'Fox',
    id: 'tag',
    slug: 'fox',
    color: '#123456',
    userId: 'owner',
    createdAt: '',
    updatedAt: '',
  };
  // PocketBase already holds the other editor’s rename when this dialog writes.
  let saved = { ...tag, user: 'owner', name: 'Owl', slug: 'owl' };
  vi.spyOn(pb, 'send').mockImplementation(async (_, options) => {
    if (options?.method === 'PATCH') saved = { ...saved, ...(options.body as object) };
    return saved;
  });
  const user = userEvent.setup();
  renderWithProviders(
    <AuthContext.Provider value={auth}>
      <EditTagDialog tag={tag} />
    </AuthContext.Provider>
  );
  for (const name of ['Edit Fox', 'Select color #EF4444', 'Update tag'])
    await user.click(screen.getByRole('button', { name }));
  await vi.waitFor(() => expect(saved.color).toBe('#EF4444'));
  expect(saved.name).toBe('Owl');
});
