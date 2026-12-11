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
