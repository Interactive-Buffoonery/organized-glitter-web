import { ClientResponseError } from 'pocketbase';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { store, methods } = vi.hoisted(() => {
  const listeners: Array<(token: string, record: { id: string } | null) => void> = [];
  return {
    store: {
      token: 'token-a',
      record: { id: 'account-a' } as { id: string } | null,
      onChange: (listener: (token: string, record: { id: string } | null) => void) =>
        listeners.push(listener),
      save(token: string, record: { id: string } | null) {
        this.token = token;
        this.record = record;
        listeners.forEach(listener => listener(token, this.record));
      },
    },
    methods: { create: vi.fn() },
  };
});
vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: store,
    collection: () => methods,
  },
}));
vi.mock('@/services/auth', () => ({
  isAuthenticated: () => Boolean(store.token),
  getCurrentUserId: () => store.record?.id ?? null,
}));

import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { TagService } from '../tags.service';

const rejection = (field: string, code: string) =>
  new ClientResponseError({
    status: 400,
    response: { data: { [field]: { code, message: 'Rejected.' } } },
  });

const rateLimited = new ClientResponseError({ status: 429, response: { status: 429 } });

const linkTag = () => {
  const identity = captureSessionIdentity();
  return TagService.addTagToProject('project-a', 'tag-a', () => isCurrentSessionIdentity(identity));
};

const signOutAndBackIn = () => {
  store.save('', null);
  store.save('new-token-a', { id: 'account-a' });
};

// Uses the actual service with a mocked network boundary to control when requests settle.
describe('tag linking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.save('token-a', { id: 'account-a' });
    methods.create.mockResolvedValue({ id: 'relation-a' });
  });

  it('does not create a relation after logout and same-account login', async () => {
    const identity = captureSessionIdentity();
    signOutAndBackIn();
    const result = await TagService.addTagToProject('project-a', 'tag-a', () =>
      isCurrentSessionIdentity(identity)
    );
    expect(methods.create).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'error', error: { reason: 'session_changed' } });
  });

  it.each([
    ['saved', () => Promise.resolve({ id: 'relation-a' })],
    ['already linked', () => Promise.reject(rejection('tag', 'validation_not_unique'))],
  ])('reports a session change while a link is %s', async (_outcome, settle) => {
    methods.create.mockImplementation(() => {
      signOutAndBackIn();
      return settle();
    });
    expect(await linkTag()).toMatchObject({
      status: 'error',
      error: { reason: 'session_changed' },
    });
  });

  it('permits same-account token refresh while the link is saved', async () => {
    methods.create.mockImplementation(async () => {
      store.save('refreshed-token-a', { id: 'account-a' });
      return { id: 'relation-a' };
    });
    expect((await linkTag()).status).toBe('success');
    expect(methods.create).toHaveBeenCalledExactlyOnceWith({ project: 'project-a', tag: 'tag-a' });
  });

  it('treats an existing link as success', async () => {
    methods.create.mockRejectedValue(rejection('tag', 'validation_not_unique'));
    expect((await linkTag()).status).toBe('success');
  });

  it.each([
    ['a missing tag', rejection('tag', 'validation_missing_rel_records')],
    ['a rejected create', new ClientResponseError({ status: 400, response: { data: {} } })],
    ['a dropped connection', new ClientResponseError({ status: 0 })],
  ])('reports %s as an error', async (_cause, error) => {
    methods.create.mockRejectedValue(error);
    expect(await linkTag()).toMatchObject({
      status: 'error',
      error: { status: error.status, response: error.response },
    });
    expect(methods.create).toHaveBeenCalledOnce();
  });

  describe('when the server refuses a link as too many requests', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('waits, then saves the link', async () => {
      methods.create.mockRejectedValueOnce(rateLimited);
      const linking = linkTag();
      await vi.advanceTimersByTimeAsync(500);
      expect(methods.create).toHaveBeenCalledOnce();
      await vi.runAllTimersAsync();
      expect((await linking).status).toBe('success');
      expect(methods.create).toHaveBeenCalledTimes(2);
    });

    it('keeps trying past two 5 second windows, then reports the refusal', async () => {
      methods.create.mockRejectedValue(rateLimited);
      const settled = vi.fn();
      const linking = linkTag().finally(settled);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(settled).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(5_000);
      expect(settled).toHaveBeenCalled();
      expect(await linking).toMatchObject({ status: 'error', error: { status: 429 } });
    });

    it.each([
      ['with a caller check', linkTag],
      ['without a caller check', () => TagService.addTagToProject('project-a', 'tag-a')],
    ])('sends nothing more after the account changes during the wait, %s', async (_kind, link) => {
      methods.create.mockRejectedValueOnce(rateLimited);
      const linking = link();
      await vi.advanceTimersByTimeAsync(500);
      store.save('token-b', { id: 'account-b' });
      await vi.runAllTimersAsync();
      expect(await linking).toMatchObject({
        status: 'error',
        error: { reason: 'session_changed' },
      });
      expect(methods.create).toHaveBeenCalledOnce();
    });
  });
});
