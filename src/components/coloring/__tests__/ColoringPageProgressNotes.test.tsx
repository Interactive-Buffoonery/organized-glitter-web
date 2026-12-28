import { ClientResponseError } from 'pocketbase';
import type { ComponentProps } from 'react';
import { expect, it, vi } from 'vitest';

import { AuthContext } from '@/contexts/AuthContext';
import { renderWithProviders, screen, userEvent, waitFor } from '@/test-utils';
import { ColoringPageProgressNotes } from '../ColoringPageProgressNotes';

const server = vi.hoisted(() => ({
  notes: [] as Record<string, unknown>[],
  online: true,
  create: vi.fn(),
}));

// Network boundary: a real backend cannot save a note and then drop its response on demand.
vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: {
      isValid: true,
      token: 'token',
      record: { id: 'user-1' },
      onChange: () => () => {},
    },
    filter: (expression: string) => expression,
    collection: () => ({
      create: server.create,
      getOne: async (id: string) => {
        if (!server.online) throw new ClientResponseError({ status: 0 });
        const note = server.notes.find(row => row.id === id);
        if (!note) throw new ClientResponseError({ status: 404 });
        return note;
      },
      getFullList: async () => [...server.notes],
    }),
  },
  getFileUrl: () => '',
}));

it('saves one note when a retry follows a save whose response was lost', async () => {
  server.create.mockImplementation(async (payload: Record<string, unknown>) => {
    if (server.notes.some(note => note.id === payload.id)) {
      throw new ClientResponseError({
        status: 400,
        response: { data: { id: { code: 'validation_not_unique', message: 'Must be unique.' } } },
      });
    }
    const note = {
      created: '2026-12-01 12:00:00.000Z',
      updated: '2026-12-01 12:00:00.000Z',
      ...payload,
      id: payload.id ?? `server-${server.notes.length}`,
    };
    server.notes.push(note);
    if (!server.online) throw new ClientResponseError({ status: 0 });
    return note;
  });
  const user = userEvent.setup();
  renderWithProviders(
    <AuthContext.Provider
      value={{ user: { id: 'user-1' } } as ComponentProps<typeof AuthContext.Provider>['value']}
    >
      <ColoringPageProgressNotes pageId="page-1" />
    </AuthContext.Provider>
  );
  const composer = () => screen.getByRole('textbox', { name: 'Progress note' });
  await waitFor(() => expect(composer()).toBeEnabled());
  await user.type(composer(), 'Finished the sky');

  server.online = false;
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(
    await screen.findByText('Could not add the progress note. Please try again.')
  ).toBeVisible();
  expect(composer()).toHaveValue('Finished the sky');

  server.online = true;
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(composer()).toHaveValue(''));

  expect(server.create).toHaveBeenCalledTimes(2);
  expect(server.notes.map(note => note.content)).toStrictEqual(['Finished the sky']);
});
