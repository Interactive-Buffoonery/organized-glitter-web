import type { ComponentProps } from 'react';
import { toast } from 'sonner';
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

async function startAddingFox(failRemovalLookup = false) {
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
  // Hold the first PocketBase create and track what a removal's link lookup would return.
  const first = Promise.withResolvers<void>();
  const removal = Promise.withResolvers<boolean>();
  let creates = 0;
  let linked = false;
  let lookups = 0;
  vi.spyOn(pb, 'send').mockImplementation(async (path, options) => {
    if (options?.method === 'POST') {
      if (++creates === 1) await first.promise;
      linked = true;
      return { id: 'link' };
    }
    if (options?.method === 'DELETE') {
      if (!(await removal.promise)) throw new Error('Delete failed');
      linked = false;
      return true;
    }
    if (path.endsWith('/records')) {
      if (path.endsWith('/project_tags/records')) {
        lookups++;
        if (failRemovalLookup && lookups === 1) throw new Error('Removal lookup failed');
      }
      const items = path.endsWith('/tags/records') ? [tag] : linked ? [{ id: 'link' }] : [];
      return { items, page: 1, perPage: 200, totalItems: items.length, totalPages: 1 };
    }
    return { user: 'owner' };
  });
  const user = userEvent.setup();
  const onTagsChange = vi.fn();
  renderWithProviders(<InlineTagManager projectId="kit" onTagsChange={onTagsChange} />, {
    queryClient,
  });
  const add = async () => {
    await user.click(screen.getByRole('button', { name: 'Add tag' }));
    await user.click(await screen.findByRole('option', { name: 'Fox' }));
  };
  const remove = async () => {
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Remove Fox tag' }));
    expect(screen.queryByRole('button', { name: 'Remove Fox tag' })).toBeNull();
  };
  await add();
  await waitFor(() => expect(creates).toBe(1));
  const settled = () => waitFor(() => expect(queryClient.isMutating()).toBe(0));
  return {
    onTagsChange,
    first,
    removal,
    user,
    add,
    remove,
    settled,
    linked: () => linked,
    lookups: () => lookups,
  };
}

it('persists a removal made while the add is pending', async () => {
  const fox = await startAddingFox();
  await fox.remove();
  fox.removal.resolve(true);
  fox.first.resolve();
  await fox.settled();
  expect(fox.linked()).toBe(false);
});

it('keeps the trigger disabled until a queued removal finishes', async () => {
  const fox = await startAddingFox();
  await fox.remove();
  fox.first.resolve();
  await waitFor(() => expect(fox.lookups()).toBe(1));
  const trigger = screen.getByRole('button', { name: 'Add tag' });
  expect(trigger).toBeDisabled();
  fox.removal.resolve(true);
  await waitFor(() => expect(trigger).toBeEnabled());
});

it('restores a confirmed add when the queued delete fails', async () => {
  const fox = await startAddingFox();
  await fox.remove();
  fox.first.resolve();
  await waitFor(() => expect(fox.lookups()).toBe(1));
  fox.removal.resolve(false);
  await fox.settled();
  expect(screen.getByRole('button', { name: 'Remove Fox tag' })).toBeVisible();
});

it('keeps new search text typed while an add settles', async () => {
  const fox = await startAddingFox();
  await fox.user.type(screen.getByPlaceholderText('Search or create tags...'), 'Owl');
  fox.first.resolve();
  await fox.settled();
  expect(screen.getByPlaceholderText('Search or create tags...')).toHaveValue('Owl');
});

it('allows a successful re-add after both queued changes fail', async () => {
  const fox = await startAddingFox(true);
  await fox.remove();
  fox.first.reject(new Error('First create failed'));
  await fox.settled();
  expect(screen.queryByRole('button', { name: 'Remove Fox tag' })).toBeNull();
  expect(fox.lookups()).toBe(1);
  await fox.add();
  await fox.settled();
  expect(fox.linked()).toBe(true);
  expect(screen.getByRole('button', { name: 'Remove Fox tag' })).toBeVisible();
});

it('does not notify or roll back an add after switching accounts', async () => {
  const fox = await startAddingFox();
  const error = vi.spyOn(toast, 'error');
  signInForTest('other');
  fox.first.resolve();
  await fox.settled();
  expect(error).not.toHaveBeenCalled();
  expect(fox.onTagsChange).toHaveBeenCalledTimes(1);
});

it('stops creating a tag when the account changes during the name lookup', async () => {
  const fox = await startAddingFox();
  fox.first.resolve();
  await fox.settled();
  await fox.user.click(screen.getByRole('button', { name: 'Add tag' }));
  await fox.user.type(screen.getByPlaceholderText('Search or create tags...'), 'Owl');
  const lookup = Promise.withResolvers<void>();
  const writes: string[] = [];
  vi.mocked(pb.send).mockImplementation(async (path, options) => {
    if (options?.method === 'POST') {
      writes.push(path);
      throw new Error('Unexpected create');
    }
    await lookup.promise;
    return { items: [], totalPages: 1 };
  });
  const create = screen.getByRole('option', { name: 'Create "Owl"' });
  await fox.user.click(create);
  expect(create).toHaveAttribute('aria-disabled', 'true');
  signInForTest('other');
  lookup.resolve();
  await waitFor(() => expect(create).not.toHaveAttribute('aria-disabled', 'true'));
  expect(writes).toEqual([]);
});

it('does not run a queued removal in another session', async () => {
  const fox = await startAddingFox();
  await fox.remove();
  signInForTest('other');
  fox.first.resolve();
  await fox.settled();
  expect(fox.lookups()).toBe(0);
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
