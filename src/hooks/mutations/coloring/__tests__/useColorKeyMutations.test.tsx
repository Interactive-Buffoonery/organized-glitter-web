import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ClientResponseError } from 'pocketbase';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryKeys } from '@/hooks/queries/queryKeys';
import {
  useCreateColorKey,
  useCreateSymbolRequest,
  useDeleteColorKey,
  useReorderColorKeys,
  useSetupColorKeys,
  useUpdateColorKey,
} from '../useColorKeyMutations';

const service = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  setup: vi.fn(),
  createRequest: vi.fn(),
}));
vi.mock('@/services/pocketbase/colorKeys.service', () => ({ ColorKeysService: service }));
vi.mock('@/services/auth', () => ({ getCurrentUserId: () => 'owner' }));

const row = (id: string, position: number, extra: Record<string, unknown> = {}) => ({
  id,
  position,
  created: `2026-01-0${position + 1}`,
  symbol: 'u:0031',
  code: '',
  ...extra,
});

let client: QueryClient;
const listKey = queryKeys.coloring.colorKeys.list('owner', 'page');
const historyKey = queryKeys.coloring.colorKeys.history('owner');
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

beforeEach(() => {
  vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
});

describe('color key mutations', () => {
  it('adds a created key in strip order and refreshes code history', async () => {
    client.setQueryData(listKey, [row('a', 0), row('c', 2)]);
    client.setQueryData(historyKey, []);
    service.create.mockResolvedValue(row('b', 1));
    const { result } = renderHook(() => useCreateColorKey('page', 'owner'), { wrapper });
    await act(() => result.current.mutateAsync({ symbol: 'u:0031', position: 1 }));
    expect(client.getQueryData<{ id: string }[]>(listKey)?.map(key => key.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(client.getQueryState(historyKey)?.isInvalidated).toBe(true);
  });

  it('stores the server record after update, including a resolved symbol', async () => {
    client.setQueryData(listKey, [row('a', 0, { symbol: 'r:abcdefghijklmno' })]);
    service.update.mockResolvedValue(row('a', 0, { symbol: 'u:03C8', code: '654' }));
    const { result } = renderHook(() => useUpdateColorKey('page', 'owner'), { wrapper });
    await act(() =>
      result.current.mutateAsync({ id: 'a', input: { symbol: 'r:abcdefghijklmno', code: '654' } })
    );
    expect(client.getQueryData(listKey)).toEqual([row('a', 0, { symbol: 'u:03C8', code: '654' })]);
  });

  it('removes a deleted key right away and restores it when the delete fails', async () => {
    client.setQueryData(listKey, [row('a', 0), row('b', 1)]);
    let reject: (error: Error) => void = () => {};
    service.remove.mockReturnValue(new Promise((_, fail) => (reject = fail)));
    const { result } = renderHook(() => useDeleteColorKey('page', 'owner'), { wrapper });
    let pending: Promise<unknown> = Promise.resolve();
    await act(async () => {
      pending = result.current.mutateAsync('a').catch(() => {});
    });
    await vi.waitFor(() =>
      expect(client.getQueryData<{ id: string }[]>(listKey)?.map(key => key.id)).toEqual(['b'])
    );
    await act(async () => {
      reject(new Error('offline'));
      await pending;
    });
    expect(client.getQueryData<{ id: string }[]>(listKey)?.map(key => key.id)).toEqual(['a', 'b']);
  });

  it('writes positions 0 to n-1 only for the rows that moved', async () => {
    const a = row('a', 0);
    const b = row('b', 1);
    const c = row('c', 2);
    const d = row('d', 5);
    client.setQueryData(listKey, [a, b, c, d]);
    service.update.mockImplementation((id: string, _user: string, input: { position: number }) =>
      Promise.resolve(row(id, input.position))
    );
    const { result } = renderHook(() => useReorderColorKeys('page', 'owner'), { wrapper });
    await act(() => result.current.mutateAsync([c, b, a, d]));
    expect(service.update.mock.calls).toEqual([
      ['c', 'owner', { position: 0 }],
      ['a', 'owner', { position: 2 }],
      ['d', 'owner', { position: 3 }],
    ]);
    expect(
      client
        .getQueryData<{ id: string; position: number }[]>(listKey)
        ?.map(key => [key.id, key.position])
    ).toEqual([
      ['c', 0],
      ['b', 1],
      ['a', 2],
      ['d', 3],
    ]);
  });

  it('writes nothing when the order already matches the positions', async () => {
    const rows = [row('a', 0), row('b', 1)];
    client.setQueryData(listKey, rows);
    const { result } = renderHook(() => useReorderColorKeys('page', 'owner'), { wrapper });
    await act(() => result.current.mutateAsync(rows));
    expect(service.update).not.toHaveBeenCalled();
  });

  it.each([
    ['succeeds', () => Promise.resolve(row('c', 2))],
    ['fails', () => Promise.reject(new Error('offline'))],
  ])(
    'reverts saved rows, restores the order and reloads when a write fails and the revert %s',
    async (_, revert) => {
      const rows = [row('a', 0), row('b', 1), row('c', 2)];
      client.setQueryData(listKey, rows);
      service.update
        .mockImplementationOnce((id: string, _user: string, input: { position: number }) =>
          Promise.resolve(row(id, input.position))
        )
        .mockRejectedValueOnce(new Error('busy'))
        .mockImplementationOnce(revert);
      const { result } = renderHook(() => useReorderColorKeys('page', 'owner'), { wrapper });
      let failure: unknown;
      await act(() =>
        result.current.mutateAsync([rows[2], rows[1], rows[0]]).catch(error => {
          failure = error;
        })
      );
      expect(failure).toEqual(new Error('busy'));
      expect(service.update.mock.calls).toEqual([
        ['c', 'owner', { position: 0 }],
        ['a', 'owner', { position: 2 }],
        ['c', 'owner', { position: 2 }],
      ]);
      expect(client.getQueryData(listKey)).toEqual(rows);
      expect(client.getQueryState(listKey)?.isInvalidated).toBe(true);
    }
  );

  it('sends every moved row without waiting for the one before it', async () => {
    const rows = [row('a', 0), row('b', 1), row('c', 2)];
    client.setQueryData(listKey, rows);
    const replies: (() => void)[] = [];
    service.update.mockImplementation(
      (id: string, _user: string, input: { position: number }) =>
        new Promise(resolve => replies.push(() => resolve(row(id, input.position))))
    );
    const { result } = renderHook(() => useReorderColorKeys('page', 'owner'), { wrapper });
    let pending: Promise<unknown> = Promise.resolve();
    await act(async () => {
      pending = result.current.mutateAsync([rows[2], rows[0], rows[1]]);
    });
    await vi.waitFor(() => expect(replies).toHaveLength(3));
    await act(async () => {
      replies.forEach(reply => reply());
      await pending;
    });
  });

  it.each([
    ['another save finishes after the failure', 400, false],
    ['the failed save landed but its reply was lost', 0, true],
    ['the failed save landed behind a gateway error', 502, true],
  ])('puts every position back on the server when %s', async (_, status, landed) => {
    const rows = [row('a', 0), row('b', 1), row('c', 2)];
    client.setQueryData(listKey, rows);
    const server = new Map(rows.map(key => [key.id, key.position]));
    const failure = new ClientResponseError({ status });
    let finishLate = () => {};
    service.update.mockImplementation(
      async (id: string, _user: string, input: { position: number }) => {
        const call = service.update.mock.calls.length;
        if (call === 2) await new Promise<void>(resolve => (finishLate = resolve));
        if (call !== 1 || landed) server.set(id, input.position);
        if (call === 1) throw failure;
        return row(id, input.position);
      }
    );
    const { result } = renderHook(() => useReorderColorKeys('page', 'owner'), { wrapper });
    let caught: unknown;
    let pending: Promise<unknown> = Promise.resolve();
    await act(async () => {
      pending = result.current.mutateAsync([rows[2], rows[1], rows[0]]).catch(error => {
        caught = error;
      });
    });
    await act(async () => {
      finishLate();
      await pending;
    });
    expect(caught).toBe(failure);
    expect([...server]).toStrictEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ]);
    expect(client.getQueryData(listKey)).toStrictEqual(rows);
  });

  it('fills an empty page with the setup rows', async () => {
    client.setQueryData(listKey, []);
    client.setQueryData(historyKey, []);
    service.setup.mockResolvedValue([row('a', 0), row('b', 1)]);
    const { result } = renderHook(() => useSetupColorKeys('page', 'owner'), { wrapper });
    await act(() => result.current.mutateAsync(['u:0031', 'u:0032']));
    expect(service.setup).toHaveBeenCalledWith('page', 'owner', ['u:0031', 'u:0032']);
    expect(client.getQueryData<unknown[]>(listKey)).toHaveLength(2);
    expect(client.getQueryState(historyKey)?.isInvalidated).toBe(false);
  });

  it('reloads the page after a failed setup so it shows what the server has', async () => {
    client.setQueryData(listKey, []);
    service.setup.mockRejectedValue(new Error('This page already has symbols.'));
    const { result } = renderHook(() => useSetupColorKeys('page', 'owner'), { wrapper });
    await act(() => result.current.mutateAsync(['u:0031']).catch(() => {}));
    expect(client.getQueryState(listKey)?.isInvalidated).toBe(true);
  });

  it('reloads the page after a failed update', async () => {
    client.setQueryData(listKey, [row('a', 0)]);
    service.update.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useUpdateColorKey('page', 'owner'), { wrapper });
    await act(() => result.current.mutateAsync({ id: 'a', input: { code: '1' } }).catch(() => {}));
    expect(client.getQueryState(listKey)?.isInvalidated).toBe(true);
  });

  it('refreshes code history only when the code, name or swatch changed', async () => {
    client.setQueryData(listKey, [row('a', 0, { code: '654', color_name: '', swatch: '' })]);
    client.setQueryData(historyKey, []);
    service.update.mockResolvedValue(
      row('a', 0, { code: '654', color_name: '', swatch: '', note: 'soft' })
    );
    const { result } = renderHook(() => useUpdateColorKey('page', 'owner'), { wrapper });
    await act(() => result.current.mutateAsync({ id: 'a', input: { note: 'soft' } }));
    expect(client.getQueryState(historyKey)?.isInvalidated).toBe(false);
    service.update.mockResolvedValue(row('a', 0, { code: '655', color_name: '', swatch: '' }));
    await act(() => result.current.mutateAsync({ id: 'a', input: { code: '655' } }));
    expect(client.getQueryState(historyKey)?.isInvalidated).toBe(true);
  });

  it('sends a symbol request once, without retrying a rate limit', async () => {
    const input = {
      book_label: 'Lost Ocean, page 4',
      email: 'me@example.test',
      photo: new File([], 'p.jpg'),
    };
    service.createRequest.mockRejectedValue(new ClientResponseError({ status: 429 }));
    const { result } = renderHook(() => useCreateSymbolRequest('owner'), { wrapper });
    await expect(act(() => result.current.mutateAsync(input))).rejects.toMatchObject({
      status: 429,
    });
    expect(service.createRequest).toHaveBeenCalledTimes(1);
    expect(service.createRequest).toHaveBeenCalledWith('owner', input);
  });
});
