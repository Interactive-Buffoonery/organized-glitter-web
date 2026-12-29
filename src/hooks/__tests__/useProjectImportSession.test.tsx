import type { ReactNode } from 'react';
import { ClientResponseError } from 'pocketbase';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

const network = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn() }));

// Keep the hooks, services and session tracker real while controlling network responses.
vi.mock('@/lib/pocketbase', async () => {
  const { default: PocketBase, BaseAuthStore } = await import('pocketbase');
  const pb = new PocketBase('http://127.0.0.1', new BaseAuthStore());
  pb.collection = vi.fn((name: string) => ({
    getFullList: async () => [],
    getList: async () => ({ items: [], totalItems: 0, totalPages: 0, page: 1 }),
    getFirstListItem: async () => ({ id: 'company-1', name: 'Diamond Art Club', user: 'user-1' }),
    create: (data: Record<string, unknown>) => network.create(name, data),
    update: (id: string, data: Record<string, unknown>, options: unknown) =>
      network.update(name, id, data, options),
  })) as unknown as typeof pb.collection;
  return { pb };
});

import { clearTestSession, signInForTest } from '@/services/auth/__tests__/testSession';
import { useProjectImport } from '@/hooks/useProjectImport';
import { useImportCreateProject, type ProjectCreationResult } from '@/hooks/useImportCreateProject';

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

describe('CSV import tag links', () => {
  const importTaggedKit = async () => {
    const { result } = renderHook(() => useImportCreateProject());
    let created: ProjectCreationResult | undefined;
    await act(async () => {
      created = await result.current.createProject({
        userId: 'user-1',
        title: 'Galaxy Cat',
        tagIds: ['tag-1', 'tag-2'],
      });
    });
    return created?.tagImportResult;
  };
  const allLinked = { totalTags: 2, successfulTags: 2, failedTags: 0, errors: [] };

  beforeEach(() => {
    network.create.mockReset();
    network.update.mockReset();
    signInForTest('user-1');
    network.create.mockResolvedValue({ id: 'project-1', revision: 0 });
  });

  afterEach(clearTestSession);

  it('saves all tags of a kit in one request guarded by its revision', async () => {
    network.update.mockResolvedValue({ id: 'project-1', revision: 1 });

    expect(await importTaggedKit()).toStrictEqual(allLinked);
    expect(network.update.mock.calls).toStrictEqual([
      [
        'projects',
        'project-1',
        { og_tag_ids: '["tag-1","tag-2"]' },
        { headers: { 'X-OG-Expected-Revision': '0' } },
      ],
    ]);
    expect(network.create.mock.calls.map(([collection]) => collection)).toStrictEqual(['projects']);
  });

  it('links tags one at a time without a warning when the shared save fails', async () => {
    network.update.mockRejectedValue(new ClientResponseError({ status: 409 }));

    expect(await importTaggedKit()).toStrictEqual(allLinked);
    expect(network.create.mock.calls.slice(1)).toStrictEqual([
      ['project_tags', { project: 'project-1', tag: 'tag-1' }],
      ['project_tags', { project: 'project-1', tag: 'tag-2' }],
    ]);
  });
});
