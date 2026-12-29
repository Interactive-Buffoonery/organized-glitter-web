import type { ReactNode } from 'react';
import { ClientResponseError } from 'pocketbase';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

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

import { clearTestSession, signInForTest } from '@/services/auth/__tests__/testSession';
import { useProjectImport } from '@/hooks/useProjectImport';
import { useImportCreateProject } from '@/hooks/useImportCreateProject';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

describe('CSV import session ownership', () => {
  beforeEach(() => {
    network.create.mockReset();
    signInForTest('user-1');
  });

  afterEach(() => {
    vi.useRealTimers();
    clearTestSession();
  });

  it.each([
    ['organized', 'Title,Notes\nFirst kit,Private notes\nSecond kit,More private notes\n'],
    ['dac', 'Products,Date\nFirst kit,2026-01-01\nSecond kit,2026-01-02\n'],
  ] as const)('stops the %s import when the account changes between rows', async (kind, csv) => {
    network.create.mockImplementation(async (_collection, data) => {
      signInForTest('user-2');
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
      clearTestSession();
      signInForTest('user-1');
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

    signInForTest('user-2');
    await act(async () => {
      await vi.runAllTimersAsync();
      await expect(outcome).resolves.toMatchObject({ reason: 'session_changed' });
    });
    expect(
      network.create.mock.calls.map(([collection, data]) => [collection, data.user, data.title])
    ).toStrictEqual([['projects', 'user-1', 'Private kit']]);
  });
});

it('reports skipped Diamond Art Club orders after the import finishes', async () => {
  onTestFinished(clearTestSession);
  signInForTest('user-1');
  network.create.mockReset().mockResolvedValue({ id: 'project-1', title: 'First kit' });
  const { result } = renderHook(() => useProjectImport(), { wrapper });

  await act(async () => {
    await result.current.importDacProjectsFromCSV(
      new File(
        ['Products,Date\nFirst kit,2026-01-01\nSecond kit, Deluxe,2026-01-02\n'],
        'orders.csv'
      )
    );
  });

  expect(result.current.importStats).toMatchObject({
    successful: 1,
    validationIssues: [{ row: 3, message: expect.stringContaining('extra fields') }],
  });
});
