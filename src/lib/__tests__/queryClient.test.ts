import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MutationObserver } from '@tanstack/react-query';
import { ClientResponseError } from 'pocketbase';

const { mockCapture } = vi.hoisted(() => ({ mockCapture: vi.fn() }));
vi.mock('@/services/analytics-escape-hatch', () => ({ capture: mockCapture }));
const session = vi.hoisted(() => ({ current: 1 }));
vi.mock('@/services/auth/sessionIdentity', () => ({
  captureSessionIdentity: () => ({ epoch: session.current }),
  isCurrentSessionIdentity: ({ epoch }: { epoch: number }) => epoch === session.current,
}));

import { AlbumFullError } from '@/features/project-cover-album/coverAlbumCommands';
import { queryClient } from '@/lib/queryClient';

const failWith = async (error: unknown, options: { meta?: object; mutationKey?: unknown[] }) => {
  await new MutationObserver(queryClient, {
    mutationFn: () => Promise.reject(error),
    ...options,
  } as never)
    .mutate()
    .catch(() => undefined);
};

const failedEvents = () => mockCapture.mock.calls.filter(([event]) => event === 'mutation_failed');

describe('queryClient mutation defaults', () => {
  it('does not retry mutations with ambiguous outcomes', () => {
    expect(queryClient.getDefaultOptions().mutations?.retry).toBe(false);
  });
});

describe('queryClient mutation_failed', () => {
  beforeEach(() => mockCapture.mockClear());

  it('captures one event with the meta label, error class and status, never the message', async () => {
    const error = new ClientResponseError({
      status: 400,
      response: { message: 'private user text', data: {} },
    });

    await failWith(error, { meta: { label: 'tag_update' }, mutationKey: ['ignored'] });

    expect(failedEvents()).toEqual([
      [
        'mutation_failed',
        { mutation_label: 'tag_update', error_type: 'ClientResponseError', status: 400 },
      ],
    ]);
    expect(JSON.stringify(failedEvents())).not.toContain('private user text');
  });

  it.each([
    {
      meta: { label: 'project_cover_album' },
      input: { type: 'replace-cover', file: 'private.jpg' },
      details: { operation: 'replace_cover' },
      failure: Object.assign(new AlbumFullError(), { name: 'private.jpg' }),
      reason: 'album_full',
    },
    {
      meta: { label: 'coloring_page_update', surface: 'coloring_book_detail' },
      input: { pageId: 'private-id', command: { type: 'set-status', undoOf: 'private-timestamp' } },
      details: { operation: 'undo_status', surface: 'coloring_book_detail' },
      failure: new ClientResponseError({ status: 409 }),
      reason: 'stale_undo',
    },
    {
      meta: { label: 'color_reference_save', kind: 'swatch' },
      input: { action: 'notes', notes: 'private notes' },
      details: { operation: 'notes', reference_kind: 'swatch' },
      failure: new ClientResponseError({ status: 409 }),
      reason: 'note_conflict',
    },
  ])(
    'distinguishes success from a protected write for $meta.label without content',
    async ({ meta, input, details, failure, reason }) => {
      const save = new MutationObserver(queryClient, {
        meta,
        mutationFn: async (_data: unknown) => ({ id: 'private-id' }),
      });
      await save.mutate(input);
      const reject = new MutationObserver(queryClient, {
        meta,
        mutationFn: async (_data: unknown) => {
          throw failure;
        },
      });
      await expect(reject.mutate(input)).rejects.toBe(failure);
      const context = { mutation_label: meta.label, ...details };
      expect(mockCapture.mock.calls).toStrictEqual([
        ['mutation_succeeded', context],
        ['mutation_failed', expect.objectContaining({ ...context, reason })],
      ]);
      expect(JSON.stringify(mockCapture.mock.calls)).not.toContain('private');
    }
  );

  it('ignores unrecognized inputs and never attributes a completed write to a new session', async () => {
    const meta = { label: 'project_cover_album' };
    const save = new MutationObserver(queryClient, {
      meta,
      mutationFn: async (input: { type: string }) => {
        if (input.type === 'delete-photo') session.current += 1;
      },
    });
    await save.mutate({ type: 'private-filename' });
    await save.mutate({ type: 'delete-photo' });
    expect(mockCapture.mock.calls).toStrictEqual([]);
  });

  it('does not turn a saved photo into a failed mutation if PostHog throws', async () => {
    mockCapture.mockImplementationOnce(() => {
      throw new Error('SDK unavailable');
    });
    const save = new MutationObserver(queryClient, {
      meta: { label: 'color_reference_save', kind: 'strip' },
      mutationFn: async (_data: unknown) => 'saved',
    });
    await expect(save.mutate({ action: 'photos' })).resolves.toBe('saved');
    expect(mockCapture).toHaveBeenCalledExactlyOnceWith('mutation_succeeded', {
      mutation_label: 'color_reference_save',
      operation: 'photos',
      reference_kind: 'strip',
    });
  });

  it('falls back to a string mutation key, then unknown', async () => {
    await failWith(new TypeError('x'), { mutationKey: ['saveVerticalToggles', 'user-id'] });
    await failWith(new Error('x'), { mutationKey: [{ scope: 'object' }] });

    expect(failedEvents().map(([, properties]) => properties)).toEqual([
      { mutation_label: 'saveVerticalToggles', error_type: 'TypeError' },
      { mutation_label: 'unknown', error_type: 'Error' },
    ]);
  });

  it.each(['project_create', 'project_update'])(
    'skips %s, which project_save_failed already reports',
    async label => {
      await failWith(new Error('x'), { meta: { label } });

      expect(failedEvents()).toEqual([]);
    }
  );

  it('skips a failure that lands after the account changed', async () => {
    await new MutationObserver(queryClient, {
      mutationFn: () => {
        session.current += 1;
        return Promise.reject(new Error('x'));
      },
      meta: { label: 'tag_update' },
    })
      .mutate()
      .catch(() => undefined);

    expect(failedEvents()).toEqual([]);
  });
});
