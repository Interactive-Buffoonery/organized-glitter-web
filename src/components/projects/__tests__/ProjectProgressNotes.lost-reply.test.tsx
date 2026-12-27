import { ClientResponseError } from 'pocketbase';
import type { ComponentProps } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import { AuthContext } from '@/contexts/AuthContext';
import { renderWithProviders, screen, userEvent, waitFor } from '@/test-utils';
import { isSessionChangedError } from '@/services/auth/sessionRecovery';
import { ProgressNotesService } from '@/services/pocketbase/progressNotes.service';
import type { MarkdownString } from '@/types/markdown';
import type { ProjectType } from '@/types/project';
import ProjectProgressNotes from '../ProjectProgressNotes';

const server = vi.hoisted(() => ({
  notes: [] as Record<string, unknown>[],
  online: true,
  account: 'user-1',
  onLookup: () => {},
}));

// Network boundary: a real backend cannot save a note and then drop its response on demand.
vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: {
      isValid: true,
      token: 'token',
      get record() {
        return { id: server.account };
      },
      onChange: () => () => {},
    },
    filter: (expression: string) => expression,
    collection: () => ({
      create: async (payload: Record<string, unknown>) => {
        if (server.notes.some(note => note.id === payload.id)) {
          throw new ClientResponseError({ status: 400 });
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
      },
      getOne: async (id: string) => {
        if (!server.online) throw new ClientResponseError({ status: 0 });
        server.onLookup();
        const note = server.notes.find(row => row.id === id);
        if (!note) throw new ClientResponseError({ status: 404 });
        return note;
      },
      getFullList: async () => [...server.notes],
    }),
  },
  getFileUrl: () => '',
}));

beforeEach(() => {
  server.notes = [];
  server.online = true;
  server.account = 'user-1';
  server.onLookup = () => {};
});

it.each([
  ['the same draft once', '', ['Finished the sky']],
  ['an edited draft as its own note', ' today', ['Finished the sky', 'Finished the sky today']],
])('after a lost reply, saving again keeps %s', async (_case, edit, saved) => {
  const user = userEvent.setup();
  renderWithProviders(
    <AuthContext.Provider
      value={{ user: { id: 'user-1' } } as ComponentProps<typeof AuthContext.Provider>['value']}
    >
      <ProjectProgressNotes project={{ id: 'kit-1', status: 'progress' } as ProjectType} />
    </AuthContext.Provider>
  );
  const composer = await screen.findByRole('textbox', { name: 'Add a progress note' });
  await user.type(composer, 'Finished the sky');

  server.online = false;
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(
    await screen.findByText('Could not add the progress note. Please try again.')
  ).toBeVisible();
  expect(composer).toHaveValue('Finished the sky');

  server.online = true;
  if (edit) await user.type(composer, edit);
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(screen.getByRole('textbox', { name: 'Add a progress note' })).toHaveValue('')
  );

  expect(server.notes.map(note => note.content)).toStrictEqual(saved);
});

it('rejects a save whose id belongs to another kit', async () => {
  server.notes = [{ id: 'note00000000001', project: 'kit-2' }];

  await expect(
    ProgressNotesService.create({
      submissionId: 'note00000000001',
      project: 'kit-1',
      content: 'Finished the sky' as MarkdownString,
      date: '2026-12-01',
    })
  ).rejects.toMatchObject({ status: 400 });
});

it('does not report a recovered note to an account signed in during the check', async () => {
  server.notes = [{ id: 'note00000000001', project: 'kit-1' }];
  server.onLookup = () => {
    server.account = 'user-2';
  };

  const error = await ProgressNotesService.create({
    submissionId: 'note00000000001',
    project: 'kit-1',
    content: 'Finished the sky' as MarkdownString,
    date: '2026-12-01',
  }).catch((reason: unknown) => reason);

  expect(isSessionChangedError(error)).toBe(true);
});
