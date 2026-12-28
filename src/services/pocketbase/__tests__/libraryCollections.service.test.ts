import { ClientResponseError } from 'pocketbase';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The network boundary. The service, account checks and session tracking are real.
const { store, methods } = vi.hoisted(() => {
  const listeners: Array<(token: string, record: { id: string } | null) => void> = [];
  return {
    store: {
      token: 'token-a',
      isValid: true,
      record: { id: 'account-a' } as { id: string } | null,
      onChange: (listener: (token: string, record: { id: string } | null) => void) => {
        listeners.push(listener);
      },
      save(token: string, record: { id: string } | null) {
        this.token = token;
        this.record = record;
        listeners.forEach(listener => listener(token, record));
      },
    },
    methods: { create: vi.fn(), getList: vi.fn() },
  };
});
vi.mock('@/lib/pocketbase', () => ({
  pb: { authStore: store, collection: () => methods, filter: (expression: string) => expression },
  resolveFileUrl: () => '',
}));

import { saveLibraryMembership } from '../libraryCollections.service';

const change = {
  parent: 'collection-a',
  item: { kind: 'project' as const, id: 'kit-a' },
  label: 'Kit A',
  present: true,
};
const save = () => saveLibraryMembership('account-a', [change]);
const refusal = (status: number) => new ClientResponseError({ status });

describe('saveLibraryMembership adds', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    store.save('token-a', { id: 'account-a' });
    methods.create.mockResolvedValue({ id: 'member-a' });
    methods.getList.mockResolvedValue({ items: [] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves without looking the item up first', async () => {
    expect(await save()).toStrictEqual([]);
    expect(methods.create).toHaveBeenCalledExactlyOnceWith(
      { parent: 'collection-a', project: 'kit-a' },
      expect.anything()
    );
    expect(methods.getList).not.toHaveBeenCalled();
  });

  it.each([
    ['saved when it is already there', [{ id: 'member-a' }], []],
    ['unsaved when it is not there', [], [change]],
  ])('reports a rejected item as %s', async (_outcome, items, unsaved) => {
    methods.create.mockRejectedValue(refusal(400));
    methods.getList.mockResolvedValue({ items });
    expect(await save()).toStrictEqual(unsaved);
    expect(methods.create).toHaveBeenCalledOnce();
  });

  it('waits and tries again after too many requests', async () => {
    methods.create.mockRejectedValueOnce(refusal(429));
    const saving = save();
    await vi.advanceTimersByTimeAsync(500);
    expect(methods.create).toHaveBeenCalledOnce();
    await vi.runAllTimersAsync();
    expect(await saving).toStrictEqual([]);
    expect(methods.create).toHaveBeenCalledTimes(2);
  });

  it('leaves the item unsaved when the retry timer wakes after the deadline', async () => {
    methods.create.mockRejectedValueOnce(refusal(429));
    const saving = save();
    await vi.advanceTimersByTimeAsync(500);
    vi.setSystemTime(Date.now() + 60_000);
    await vi.runAllTimersAsync();
    expect(await saving).toStrictEqual([change]);
    expect(methods.create).toHaveBeenCalledOnce();
  });

  it('gives up within a minute when every try is refused', async () => {
    methods.create.mockRejectedValue(refusal(429));
    const saving = save();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(vi.getTimerCount()).toBe(0);
    expect(await saving).toStrictEqual([change]);
  });

  it('sends nothing more after the account changes during the wait', async () => {
    methods.create.mockRejectedValueOnce(refusal(429));
    const saving = expect(save()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(500);
    store.save('token-b', { id: 'account-b' });
    await vi.runAllTimersAsync();
    await saving;
    expect(methods.create).toHaveBeenCalledOnce();
  });
});
