import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';

import { AuthContext } from '@/contexts/AuthContext';
import { queryKeys } from '@/hooks/queries/queryKeys';
import type { NoteTarget } from '@/services/pocketbase/overview.service';
import { NoteTargetPicker } from '../NoteTargetPicker';

const state = vi.hoisted(() => ({ isMobile: false }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => state.isMobile }));

const kit = (id: string, title: string): NoteTarget => ({
  id,
  kind: 'diamond-project',
  craft: 'diamond',
  title,
  subtitle: 'Diamond painting',
  thumbnailUrl: null,
  updatedAt: '2026-12-01',
});

it('keeps the list open when a search with one match is cleared', async () => {
  const client = new QueryClient();
  const seed = (searchTerm: string, items: NoteTarget[]) =>
    client.setQueryData(
      queryKeys.noteTargets.collectionTargets('user-1', ['collection-1'], undefined, {
        searchTerm,
      }),
      { pages: [{ items, hasMore: false }], pageParams: [1] }
    );
  seed('', [kit('fox', 'Fox'), kit('owl', 'Owl')]);
  seed('fox', [kit('fox', 'Fox')]);
  const auth = { user: { id: 'user-1' } } as ComponentProps<typeof AuthContext.Provider>['value'];

  render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <NoteTargetPicker open onOpenChange={() => {}} collectionIds={['collection-1']} />
        </MemoryRouter>
      </QueryClientProvider>
    </AuthContext.Provider>
  );

  const search = screen.getByRole('searchbox', { name: 'Search kits and pages' });
  fireEvent.change(search, { target: { value: 'fox' } });
  await screen.findByRole('button', { name: /Fox/ });
  await expect.poll(() => screen.queryByRole('button', { name: /Owl/ })).toBeNull();

  fireEvent.change(search, { target: { value: '' } });

  expect(await screen.findByRole('button', { name: /Owl/ })).toBeVisible();
});

it('moves focus into the phone drawer without opening the keyboard', async () => {
  state.isMobile = true;
  const auth = { user: { id: 'user-1' } } as ComponentProps<typeof AuthContext.Provider>['value'];

  render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <NoteTargetPicker open onOpenChange={() => {}} collectionIds={[]} />
        </MemoryRouter>
      </QueryClientProvider>
    </AuthContext.Provider>
  );

  await expect.poll(() => document.activeElement).toBe(screen.getByRole('dialog'));
});
