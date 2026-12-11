import type { ReactNode } from 'react';
import { ClientResponseError } from 'pocketbase';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const network = vi.hoisted(() => ({ create: vi.fn() }));

// Keep the hooks, services and session tracker real while controlling network responses.
vi.mock('@/lib/pocketbase', async () => {
  const { default: PocketBase, BaseAuthStore } = await import('pocketbase');
  const pb = new PocketBase('http://127.0.0.1', new BaseAuthStore());
  pb.collection = vi.fn((name: string) => ({
    getFullList: async () => [],
    getList: async () => ({ items: [], totalItems: 0, totalPages: 0, page: 1 }),
    getFirstListItem: async () => ({ id: 'company-1', name: 'Diamond Art Club', user: 'user-1' }),
    create: (data: Record<string, unknown>) => network.create(name, data),
  })) as unknown as typeof pb.collection;
  return { pb };
});

import { pb } from '@/lib/pocketbase';
import { useProjectImport } from '@/hooks/useProjectImport';
import { useImportCreateProject } from '@/hooks/useImportCreateProject';

function signIn(accountId: string) {
  const payload = btoa(JSON.stringify({ id: accountId, exp: 4102444800 }));
  pb.authStore.save(`header.${payload}.signature`, { id: accountId });
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

describe('CSV import session ownership', () => {
  beforeEach(() => {
    network.create.mockReset();
    signIn('user-1');
  });

  afterEach(() => {
    vi.useRealTimers();
    pb.authStore.clear();
  });

  it.each([
    ['organized', 'Title,Notes\nFirst kit,Private notes\nSecond kit,More private notes\n'],
    ['dac', 'Products,Date\nFirst kit,2026-01-01\nSecond kit,2026-01-02\n'],
  ] as const)('stops the %s import when the account changes between rows', async (kind, csv) => {
    network.create.mockImplementation(async (_collection, data) => {
      signIn('user-2');
      return { id: 'project-1', ...data };
    });
    const { result } = renderHook(() => useProjectImport(), { wrapper });
    let imported: boolean | undefined;

    await act(async () => {
      const file = new File([csv], 'projects.csv', { type: 'text/csv' });
      imported = await (kind === 'organized'
        ? result.current.importProjectsFromCSV(file)
        : result.current.importDacProjectsFromCSV(file));
    });

    expect(imported).toBe(false);
    expect(
      network.create.mock.calls.map(([collection, data]) => [collection, data.user, data.title])
    ).toStrictEqual([['projects', 'user-1', 'First kit']]);
    expect(result.current.importStats.errors).toStrictEqual([
      expect.stringContaining('Session changed'),
    ]);
  });

  it('stops before importing projects when the session changes during tag creation', async () => {
    network.create.mockImplementation(async () => {
      pb.authStore.clear();
      signIn('user-1');
      throw new Error('Connection closed');
    });
    const { result } = renderHook(() => useProjectImport(), { wrapper });
    let imported: boolean | undefined;

    await act(async () => {
      imported = await result.current.importProjectsFromCSV(
        new File(['Title,Tags\nFirst kit,New tag\nSecond kit,Another tag\n'], 'projects.csv')
      );
    });

    expect(imported).toBe(false);
    expect(
      network.create.mock.calls.map(([collection, data]) => [collection, data.user, data.name])
    ).toStrictEqual([['tags', 'user-1', 'New tag']]);
    expect(result.current.importStats.errors).toStrictEqual([
      expect.stringContaining('Session changed'),
    ]);
  });

  it('does not retry a queued project write after signing into another account', async () => {
    vi.useFakeTimers();
    network.create.mockRejectedValue(new ClientResponseError({ status: 429 }));
    const { result } = renderHook(() => useImportCreateProject());
    let outcome: Promise<unknown> | undefined;

    await act(async () => {
      outcome = result.current.createProject({ userId: 'user-1', title: 'Private kit' }).then(
        () => 'created',
        error => error
      );
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(
      network.create.mock.calls.map(([collection, data]) => [collection, data.user, data.title])
    ).toStrictEqual([['projects', 'user-1', 'Private kit']]);

    signIn('user-2');
    await act(async () => {
      await vi.runAllTimersAsync();
      await expect(outcome).resolves.toMatchObject({ reason: 'session_changed' });
    });
    expect(
      network.create.mock.calls.map(([collection, data]) => [collection, data.user, data.title])
    ).toStrictEqual([['projects', 'user-1', 'Private kit']]);
  });
});
