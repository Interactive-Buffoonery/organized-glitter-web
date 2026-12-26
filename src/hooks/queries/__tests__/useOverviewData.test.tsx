import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { AuthContext, type AuthContextType } from '@/contexts/AuthContext';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { createTestQueryClient, renderWithProviders, screen, waitFor } from '@/test-utils';
import { useOverviewData } from '../useOverviewData';

// The network boundary: the real PocketBase client, so cancelling is real, over a stubbed fetch.
vi.mock('@/lib/pocketbase', async () => {
  const { default: PocketBase } = await import('pocketbase');
  const pb = new PocketBase('http://pocketbase.test');
  pb.autoCancellation(false);
  return { pb, resolveFileUrl: () => '' };
});

type PendingRequest = {
  path: string;
  user: string;
  signal?: AbortSignal | null;
  reply: (body: unknown, status?: number) => void;
};

let requests: PendingRequest[] = [];

const DIAMOND = '/api/collections/projects/records';
const COLORING = '/api/collections/coloring_pages/records';
const SETTINGS = '/api/collections/user_dashboard_settings/records';

const kit = (user: string) => ({ id: 'kit', user, title: `Kit of ${user}` });
const page = (user: string) => ({
  id: 'page',
  book: 'book',
  page_number: 7,
  photos: [],
  updated: '2026-12-01 10:00:00.000Z',
  expand: { book: { id: 'book', title: `Book of ${user}` } },
});
const list = (items: unknown[]) => ({
  page: 1,
  perPage: 1000,
  totalItems: items.length,
  totalPages: 1,
  items,
});

beforeEach(() => {
  requests = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string, init: RequestInit) => {
      const url = new URL(input);
      if (![DIAMOND, COLORING, SETTINGS].includes(url.pathname)) {
        return Promise.resolve(Response.json(list([])));
      }
      return new Promise<Response>((resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(new DOMException('The request was aborted.', 'AbortError'))
        );
        requests.push({
          path: url.pathname,
          user: url.search.match(/anna|beth/)?.[0] ?? '',
          signal: init.signal,
          reply: (body, status = 200) => resolve(Response.json(body, { status })),
        });
      });
    })
  );
});

afterEach(() => vi.unstubAllGlobals());

const answer = (path: string, body: (request: PendingRequest) => unknown, status?: number) =>
  act(async () => {
    requests
      .filter(request => request.path === path)
      .forEach(request => request.reply(body(request), status));
  });
const answerSettings = (diamond_painting: boolean, coloring_books: boolean) =>
  answer(SETTINGS, () => list([{ vertical_enabled: { diamond_painting, coloring_books } }]));
const answerLists = async () => {
  await answer(DIAMOND, ({ user }) => list([kit(user)]));
  await answer(COLORING, ({ user }) => list([page(user)]));
};
const started = (path: string) => requests.filter(request => request.path === path).length;
const cancelled = () => requests.filter(request => request.signal?.aborted).map(({ path }) => path);

function Home({ userId }: { userId: string }) {
  const { isLoading, ...verticals } = useEnabledVerticals(userId);
  const { data } = useOverviewData({ verticals, verticalsLoading: isLoading });
  return (
    <ul>
      {data?.items.map(item => (
        <li key={item.key}>{item.title}</li>
      ))}
    </ul>
  );
}

const home = (userId: string) => (
  <AuthContext.Provider
    value={{ user: { id: userId, timezone: 'UTC' } } as unknown as AuthContextType}
  >
    <Home userId={userId} />
  </AuthContext.Provider>
);

const titles = () => screen.queryAllByRole('listitem').map(item => item.textContent);

it.each([
  {
    crafts: 'diamond painting only',
    reply: () => answerSettings(true, false),
    shown: ['Kit of anna'],
    dropped: [COLORING, COLORING],
  },
  {
    crafts: 'coloring only',
    reply: () => answerSettings(false, true),
    shown: ['Book of anna'],
    dropped: [DIAMOND, DIAMOND],
  },
  {
    crafts: 'both crafts',
    reply: () => answerSettings(true, true),
    shown: ['Book of anna', 'Kit of anna'],
    dropped: [],
  },
  {
    crafts: 'diamond painting when the settings fail',
    reply: () => answer(SETTINGS, () => ({}), 500),
    shown: ['Kit of anna'],
    dropped: [COLORING, COLORING],
  },
])('starts both lists early, then keeps $crafts', async ({ reply, shown, dropped }) => {
  renderWithProviders(home('anna'));
  await waitFor(() => expect([started(DIAMOND), started(COLORING)]).toStrictEqual([2, 2]));

  await reply();
  await waitFor(() => expect(cancelled()).toStrictEqual(dropped));
  await answerLists();

  await waitFor(() => expect(titles().sort()).toStrictEqual(shown));
  expect([started(DIAMOND), started(COLORING)]).toStrictEqual([2, 2]);
});

it('shows nothing until the settings say which crafts to show', async () => {
  const queryClient = createTestQueryClient();
  renderWithProviders(home('anna'), { queryClient });
  await waitFor(() => expect(started(COLORING)).toBe(2));

  await answerLists();
  expect(titles()).toStrictEqual([]);
  expect(
    queryClient
      .getQueriesData({ queryKey: queryKeys.stats.overview('anna') })
      .filter(([, data]) => data)
  ).toStrictEqual([]);

  await answerSettings(true, false);
  await waitFor(() => expect(titles()).toStrictEqual(['Kit of anna']));
});

it('asks for the lists again when the craft settings change', async () => {
  const queryClient = createTestQueryClient();
  renderWithProviders(home('anna'), { queryClient });
  await waitFor(() => expect(started(COLORING)).toBe(2));
  await answerSettings(true, false);
  await answerLists();
  await waitFor(() => expect(titles()).toStrictEqual(['Kit of anna']));

  act(() => {
    queryClient.setQueryData(queryKeys.dashboardSettings.verticals('anna'), {
      diamond_painting: false,
      coloring_books: true,
    });
  });
  await waitFor(() => expect(started(COLORING)).toBe(4));
  await answerLists();

  await waitFor(() => expect(titles()).toStrictEqual(['Book of anna']));
});

it('cancels the first account and shows only the second after a switch', async () => {
  const { rerender } = renderWithProviders(home('anna'));
  await waitFor(() => expect(started(COLORING)).toBe(2));

  rerender(home('beth'));
  await waitFor(() => expect(started(COLORING)).toBe(4));
  expect(cancelled().sort()).toStrictEqual([COLORING, COLORING, DIAMOND, DIAMOND]);
  await answerSettings(true, true);
  await answerLists();

  await waitFor(() => expect(titles().sort()).toStrictEqual(['Book of beth', 'Kit of beth']));
});
