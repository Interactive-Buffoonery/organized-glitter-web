/**
 * Regression tests for src/lib/pocketbase.ts
 *
 * These tests lock in the fix for #108. The bug had two layers:
 *   1. A custom request-deduplication layer in beforeSend that imposed a
 *      5-second per-URL lock on every GET, masquerading as deduplication.
 *   2. PocketBase SDK auto-cancellation aborting React Query refetches that
 *      shared the default `requestKey = "GET <path>"` with other in-flight reads.
 *
 * The fix removed (1) entirely and disabled (2) globally via `pb.autoCancellation(false)`.
 * These tests assert both invariants and that the unrelated rate-limit/timing
 * logic preserved alongside the fix still functions.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import PocketBase, { LocalAuthStore, type SendOptions } from 'pocketbase';

const { mockCapture } = vi.hoisted(() => ({
  mockCapture: vi.fn(),
}));
vi.mock('@/services/accountDeletion/intentStore', () => ({
  deletionIntents: { get: vi.fn().mockResolvedValue(undefined) },
}));

vi.mock('@/utils/logger', () => ({
  createLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

vi.mock('@/services/analytics-escape-hatch', () => ({
  capture: mockCapture,
  captureException: vi.fn(),
}));

// Minimal SendOptions with the shape the SDK's `beforeSend` expects.
const buildGetOptions = (): SendOptions => ({ method: 'GET', headers: {} });

describe('src/lib/pocketbase', () => {
  describe('afterSend: hook preserved by #108 fix', () => {
    let pb: PocketBase;

    beforeEach(async () => {
      const mod = await import('@/lib/pocketbase');
      pb = mod.pb;
    });

    it('reports a revoked current token through the real SDK send path', async () => {
      const { subscribeToInvalidSession } = await import('@/services/auth/sessionRecovery');
      const listener = vi.fn();
      const unsubscribe = subscribeToInvalidSession(listener);
      pb.authStore.save('revoked-token', { id: 'account-a' });
      Object.defineProperty(pb.authStore, 'isValid', { configurable: true, get: () => true });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));

      try {
        await expect(
          pb.send('/api/collections/projects/records', { method: 'GET' })
        ).rejects.toMatchObject({
          status: 401,
        });
        expect(listener).toHaveBeenCalledWith('revoked-token');
      } finally {
        unsubscribe();
        pb.authStore.clear();
        Reflect.deleteProperty(pb.authStore, 'isValid');
        vi.unstubAllGlobals();
      }
    });

    it('stops a rate-limited request when its session retires before dispatch', async () => {
      const { createSessionIdentityTracker } = await import('@/services/auth/sessionEpoch');
      const { isSessionChangedError } = await import('@/services/auth/sessionRecovery');
      const account = { id: 'account-a', collectionName: 'users' };
      pb.authStore.save('reused-token', account);
      Object.defineProperty(pb.authStore, 'isValid', { configurable: true, get: () => true });
      const otherTabStore = new LocalAuthStore();
      createSessionIdentityTracker(otherTabStore, localStorage);
      const fetchSpy = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
      vi.stubGlobal('fetch', fetchSpy);

      pb.afterSend!(new Response('{}', { status: 429 }), {});
      pb.afterSend!(new Response('{}', { status: 429 }), {});
      pb.afterSend!(new Response('{}', { status: 429 }), {});
      await pb.beforeSend!('https://example.test/api/prime', buildGetOptions());
      const request = pb.send('/api/collections/projects/records', {
        method: 'POST',
        body: { title: 'Old session' },
      });
      otherTabStore.clear();
      otherTabStore.save('reused-token', account);

      try {
        await expect(request).rejects.toSatisfy(isSessionChangedError);
        expect(fetchSpy).not.toHaveBeenCalled();
      } finally {
        pb.afterSend!(new Response('{}', { status: 200 }), {});
        pb.authStore.clear();
        Reflect.deleteProperty(pb.authStore, 'isValid');
        vi.unstubAllGlobals();
      }
    });

    it('prevents a stale authenticated auth response from replacing the live session', async () => {
      const { createSessionIdentityTracker } = await import('@/services/auth/sessionEpoch');
      const { isSessionChangedError } = await import('@/services/auth/sessionRecovery');
      const account = { id: 'account-a', collectionName: 'users' };
      pb.authStore.save('reused-token', account);
      Object.defineProperty(pb.authStore, 'isValid', { configurable: true, get: () => true });
      const otherTabStore = new LocalAuthStore();
      createSessionIdentityTracker(otherTabStore, localStorage);
      let finishRequest: ((response: Response) => void) | undefined;
      vi.stubGlobal(
        'fetch',
        vi.fn(
          () =>
            new Promise<Response>(resolve => {
              finishRequest = resolve;
            })
        )
      );

      const request = pb.collection('users').authRefresh();
      await vi.waitFor(() => expect(finishRequest).toBeTypeOf('function'));
      otherTabStore.clear();
      otherTabStore.save('reused-token', account);
      const response = new Response(
        JSON.stringify({ token: 'stale-refreshed-token', record: account }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
      Object.defineProperty(response, 'url', {
        value: 'https://data.organizedglitter.app/api/collections/users/auth-refresh',
      });
      finishRequest?.(response);

      try {
        await expect(request).rejects.toSatisfy(isSessionChangedError);
        expect(pb.authStore.token).toBe('reused-token');
      } finally {
        pb.authStore.clear();
        Reflect.deleteProperty(pb.authStore, 'isValid');
        vi.unstubAllGlobals();
      }
    });

    it('does not invalidate a replacement session from a stale same-token 401', async () => {
      const { createSessionIdentityTracker } = await import('@/services/auth/sessionEpoch');
      const { subscribeToInvalidSession } = await import('@/services/auth/sessionRecovery');
      const account = { id: 'account-a', collectionName: 'users' };
      pb.authStore.save('reused-token', account);
      Object.defineProperty(pb.authStore, 'isValid', { configurable: true, get: () => true });
      const otherTabStore = new LocalAuthStore();
      createSessionIdentityTracker(otherTabStore, localStorage);
      const invalidSessionListener = vi.fn();
      const unsubscribe = subscribeToInvalidSession(invalidSessionListener);
      let finishRequest: ((response: Response) => void) | undefined;
      vi.stubGlobal(
        'fetch',
        vi.fn(
          () =>
            new Promise<Response>(resolve => {
              finishRequest = resolve;
            })
        )
      );

      const request = pb.send('/api/collections/projects/records', { method: 'GET' });
      await vi.waitFor(() => expect(finishRequest).toBeTypeOf('function'));
      otherTabStore.clear();
      otherTabStore.save('reused-token', account);
      finishRequest?.(new Response('{}', { status: 401 }));

      try {
        await expect(request).rejects.toMatchObject({ status: 401 });
        expect(invalidSessionListener).not.toHaveBeenCalled();
      } finally {
        unsubscribe();
        pb.authStore.clear();
        Reflect.deleteProperty(pb.authStore, 'isValid');
        vi.unstubAllGlobals();
      }
    });

    it('does not complete an old session write after sign-out', async () => {
      const { markSessionTokenInactive, activateSessionToken } =
        await import('@/services/auth/sessionRecovery');
      const response = new Response('{}', { status: 200 });
      markSessionTokenInactive('old-token');

      expect(() =>
        pb.afterSend!(
          response,
          {},
          {
            method: 'PATCH',
            headers: { Authorization: 'Bearer old-token' },
          }
        )
      ).toThrow(expect.objectContaining({ reason: 'session_changed' }));

      activateSessionToken('old-token');
    });
  });
  describe('reads whose reply never arrives', () => {
    let pb: PocketBase;
    // Some engines reject with a plain AbortError whatever the abort reason was.
    const lostReply = (_url: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('The operation was aborted.', 'AbortError'))
        );
      });
    const settle = (request: Promise<unknown>) => {
      const outcome = vi.fn();
      void request.then(
        value => outcome({ value }),
        error => outcome({ error })
      );
      return outcome;
    };

    beforeEach(async () => {
      pb = (await import('@/lib/pocketbase')).pb;
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    it('fails as a retryable network error after a minute', async () => {
      const { defaultQueryRetry } = await import('@/lib/queryClient');
      vi.stubGlobal('fetch', lostReply);
      const outcome = settle(pb.collection('projects').getList(1, 1));

      await vi.advanceTimersByTimeAsync(59_000);
      expect(outcome).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1_500);

      const { error } = outcome.mock.calls[0][0];
      expect(error).toMatchObject({ status: 0, isAbort: false });
      expect(defaultQueryRetry(0, error)).toBe(true);
    });

    it.each(['POST', 'PATCH', 'PUT', 'DELETE'])('never times out a %s', async method => {
      vi.stubGlobal('fetch', lostReply);
      const outcome = settle(pb.send('/api/collections/projects/records', { method }));

      await vi.advanceTimersByTimeAsync(120_000);

      expect(outcome).not.toHaveBeenCalled();
    });

    it('keeps a cancelled read cancelled, and leaves no timer behind', async () => {
      vi.stubGlobal('fetch', lostReply);
      const caller = new AbortController();
      const outcome = settle(pb.collection('projects').getList(1, 1, { signal: caller.signal }));
      await vi.advanceTimersByTimeAsync(1_000);

      caller.abort();
      await vi.advanceTimersByTimeAsync(0);

      expect(outcome.mock.calls[0][0].error).toMatchObject({ isAbort: true });
      expect(vi.getTimerCount()).toBe(0);
    });

    it('lets a slow download finish once the reply has started', async () => {
      vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => {
        const body = new ReadableStream({
          start(controller) {
            init?.signal?.addEventListener('abort', () => controller.error(init.signal?.reason));
            setTimeout(() => {
              controller.enqueue(new TextEncoder().encode('{"items":["slow"]}'));
              controller.close();
            }, 120_000);
          },
        });
        return new Response(body, { status: 200 });
      });
      const outcome = settle(pb.send('/api/stats/summary', { method: 'GET' }));

      await vi.advanceTimersByTimeAsync(121_000);

      expect(outcome).toHaveBeenCalledWith({ value: { items: ['slow'] } });
    });
  });
  describe('afterSend: api_request_failed', () => {
    let pb: PocketBase;
    const failedResponse = (status: number, path: string) => {
      const response = new Response('{}', { status });
      Object.defineProperty(response, 'url', {
        value: `https://example.test${path}?filter=secret-query`,
      });
      return response;
    };
    const failedEvents = () =>
      mockCapture.mock.calls.filter(([event]) => event === 'api_request_failed');

    beforeEach(async () => {
      pb = (await import('@/lib/pocketbase')).pb;
      mockCapture.mockClear();
    });

    it('captures one event for a 500 without ids, URLs or messages', () => {
      pb.afterSend!(
        failedResponse(500, '/api/collections/projects/records/private-record-id'),
        { status: 500, message: 'secret server message', data: {} },
        { method: 'patch' }
      );

      expect(failedEvents()).toEqual([
        [
          'api_request_failed',
          {
            status: 500,
            method: 'PATCH',
            route_label: '/api/collections/:collection/records/:id',
            has_field_errors: false,
          },
        ],
      ]);
      expect(JSON.stringify(failedEvents())).not.toMatch(/private-record-id|secret|example\.test/);
    });

    it('marks a 400 with an empty data body as having no field errors', () => {
      pb.afterSend!(
        failedResponse(400, '/api/collections/projects/records'),
        { status: 400, message: 'Something went wrong.', data: {} },
        { method: 'POST' }
      );

      expect(failedEvents()[0]?.[1]).toMatchObject({ status: 400, has_field_errors: false });
    });

    it('marks a 400 with field errors', () => {
      pb.afterSend!(
        failedResponse(400, '/api/collections/projects/records'),
        { status: 400, message: 'Failed', data: { title: { code: 'validation_required' } } },
        { method: 'POST' }
      );

      expect(failedEvents()[0]?.[1]).toMatchObject({ status: 400, has_field_errors: true });
    });

    it('does not report a failure from a session that has since changed', async () => {
      pb.authStore.save('token-a', { id: 'account-a', collectionName: 'users' });
      Object.defineProperty(pb.authStore, 'isValid', { configurable: true, get: () => true });
      const options: SendOptions = { method: 'PATCH' };
      await pb.beforeSend!('https://example.test/api/collections/projects/records/id', options);
      pb.authStore.save('token-b', { id: 'account-b', collectionName: 'users' });

      try {
        pb.afterSend!(failedResponse(500, '/api/collections/projects/records/id'), {}, options);
        expect(failedEvents()).toEqual([]);
      } finally {
        pb.authStore.clear();
        Reflect.deleteProperty(pb.authStore, 'isValid');
      }
    });

    it.each([401, 404, 429])('does not capture api_request_failed for %i', status => {
      pb.afterSend!(failedResponse(status, '/api/collections/projects/records'), {}, {});
      if (status === 429) pb.afterSend!(new Response('{}', { status: 200 }), {});

      expect(failedEvents()).toEqual([]);
    });
  });
});
