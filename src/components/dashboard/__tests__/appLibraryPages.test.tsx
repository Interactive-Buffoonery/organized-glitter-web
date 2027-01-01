import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider, useNavigate } from 'react-router-dom';
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { AuthContext, type PocketBaseUser } from '@/contexts/AuthContext';
import { FilterProvider, useFilters } from '@/contexts/FilterContext';
import { MetadataProvider } from '@/contexts/MetadataContext';
import { RecentlyEditedProvider } from '@/contexts/RecentlyEditedContext';
import { queryKeys } from '@/hooks/queries/queryKeys';
import { useDashboardData } from '@/hooks/useDashboardData';
import { usePreviewRefresh } from '@/preview/mobile';
import { ProjectLibrary } from '@/preview/ProjectLibrary';
import { createTestQueryClient, renderWithProviders } from '@/test-utils';
import ProjectsSection from '../ProjectsSection';

const { getPage, signals, server } = vi.hoisted(() => {
  // The app build is chosen by mode, which is read when modules load.
  vi.stubEnv('MODE', 'capacitor');
  return {
    getPage: vi.fn<(page: number) => Promise<string[]>>(),
    signals: [] as (AbortSignal | undefined)[],
    server: { kits: 5 },
  };
});

// The server is the only thing replaced: 5 kits, 2 to a page.
vi.mock('@/lib/pocketbase', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/pocketbase')>();
  actual.pb.collection = ((collection: string) => ({
    getFullList: async () => [],
    getList: async (
      page: number,
      perPage: number,
      options: { skipTotal?: boolean; signal?: AbortSignal }
    ) => {
      if (collection === 'projects') signals.push(options.signal);
      const titles = collection === 'projects' ? await getPage(page) : [];
      const items = titles.map(title => ({
        id: title.replace(' ', ''),
        collectionName: 'projects',
        title,
        status: 'stash',
        created: '2026-01-01 00:00:00.000Z',
        updated: '2026-01-01 00:00:00.000Z',
      }));
      const totals = options.skipTotal
        ? { totalItems: -1, totalPages: -1 }
        : { totalItems: server.kits, totalPages: Math.ceil(server.kits / 2) };
      return { page, perPage, items, ...totals };
    },
  })) as unknown as typeof actual.pb.collection;
  return actual;
});

// jsdom has no layout, so each test says when the end of the list is in view.
let reportEnd: (...inView: boolean[]) => void = () => {};
class FakeIntersectionObserver {
  constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
    reportEnd = (...inView) => callback(inView.map(isIntersecting => ({ isIntersecting })));
  }
  observe() {}
  disconnect() {
    reportEnd = () => {};
  }
}
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const user = { id: 'owner' } as PocketBaseUser;
const auth = {
  user,
  isAuthenticated: true,
  isLoading: false,
  initialCheckComplete: true,
  signOut: async () => ({ success: true, error: null }),
};

function Library() {
  usePreviewRefresh();
  return <ProjectsSection dashboardData={useDashboardData(user.id, useFilters().filters)} />;
}

function Kit() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
      <button type="button" onClick={() => navigate('/')}>
        Library
      </button>
    </>
  );
}

function openLibrary(viewType: 'list' | 'table' = 'list') {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <FilterProvider user={user} initialFilters={{ viewType }}>
            <RecentlyEditedProvider>
              <Library />
            </RecentlyEditedProvider>
          </FilterProvider>
        ),
      },
      { path: '/projects/:id', element: <Kit /> },
    ],
    // Each visit remembers how much of the list it had, so every test needs its own.
    { initialEntries: [{ pathname: '/', key: crypto.randomUUID() }] }
  );
  const queryClient = createTestQueryClient();
  // The app keeps a list for a while after it closes.
  queryClient.setQueryDefaults(queryKeys.projects.lists(), { gcTime: Infinity });
  onTestFinished(() => queryClient.clear());
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <MetadataProvider>
          <RouterProvider router={router} />
        </MetadataProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
  return queryClient;
}

/** Returns a function that turns the wide screen into a narrow one. */
function stubWideScreen() {
  const { matchMedia } = window;
  onTestFinished(() => void (window.matchMedia = matchMedia));
  let wide = true;
  window.matchMedia = query =>
    Object.assign(new EventTarget(), {
      matches: wide && query === '(min-width: 1024px)',
    }) as MediaQueryList;
  return () => (wide = false);
}

const shownKits = () =>
  within(screen.getByRole('list', { name: 'Projects' }))
    .getAllByRole('heading')
    .map(heading => heading.textContent);

// The app shell calls this when the list is pulled down.
const pullToRefresh = () =>
  act(() => (window as unknown as { refreshLibrary: () => Promise<void> }).refreshLibrary());

const scrollToEnd = (...inView: boolean[]) => act(async () => reportEnd(...inView, true));

const PAGES: Record<number, string[]> = {
  1: ['Kit 1', 'Kit 2'],
  2: ['Kit 3', 'Kit 4'],
  3: ['Kit 5'],
};

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  signals.length = 0;
  server.kits = 5;
  getPage.mockReset().mockImplementation(async page => PAGES[page]);
});

it('shows the first page and the full total while the next page is still loading', async () => {
  let sendPage2: (kits: string[]) => void = () => {};
  getPage.mockImplementation(page =>
    page === 2 ? new Promise(resolve => (sendPage2 = resolve)) : Promise.resolve(PAGES[page])
  );
  openLibrary();
  await screen.findByRole('list', { name: 'Projects' });
  expect(getPage.mock.calls).toStrictEqual([[1]]);

  await scrollToEnd();
  await scrollToEnd();
  expect(screen.getByText('Loading projects…')).toBeVisible();
  expect(shownKits()).toStrictEqual(['Kit 1', 'Kit 2']);
  expect(screen.getByText('5 projects')).toBeInTheDocument();
  expect(getPage.mock.calls).toStrictEqual([[1], [2]]);

  sendPage2(PAGES[2]);
  await screen.findByText('Kit 4');
  expect(shownKits()).toStrictEqual(['Kit 1', 'Kit 2', 'Kit 3', 'Kit 4']);
  expect(screen.getByText('5 projects')).toBeInTheDocument();
});

it.each([
  {
    change: 'a kit moves to the first page, which pushes another onto the next one',
    pages: { 1: ['Kit 4', 'Kit 1'], 2: ['Kit 2', 'Kit 3'], 3: ['Kit 5'] },
    now: ['Kit 4', 'Kit 1', 'Kit 2', 'Kit 3'],
  },
  {
    change: 'kits move between pages that load later',
    pages: { 1: ['Kit 3', 'Kit 1'], 2: ['Kit 5', 'Kit 4'], 3: ['Kit 2'] },
    now: ['Kit 3', 'Kit 1', 'Kit 5', 'Kit 4', 'Kit 2'],
  },
])('shows every kit once when $change', async ({ pages, now }) => {
  openLibrary();
  await screen.findByRole('list', { name: 'Projects' });

  // Another device changes the order while the first page is on screen.
  getPage.mockImplementation(async page => (pages as Record<number, string[]>)[page]);
  await scrollToEnd();
  await screen.findByText(pages[2][1]);
  if (now.length === 5) await scrollToEnd();

  await vi.waitFor(() => expect(shownKits()).toStrictEqual(now));
  expect(screen.getByText('5 projects')).toBeInTheDocument();
});

it('shows a kit added after the last page when the pages before it were full', async () => {
  server.kits = 4;
  openLibrary();
  await screen.findByRole('list', { name: 'Projects' });

  // Another device adds Kit 5 while the first page is on screen.
  server.kits = 5;
  await scrollToEnd();
  await screen.findByText('5 projects');
  await scrollToEnd();

  await screen.findByText('Kit 5');
  expect(shownKits()).toStrictEqual(['Kit 1', 'Kit 2', 'Kit 3', 'Kit 4', 'Kit 5']);
});

it('shows a kit that needs a new page when it is added during the second reading', async () => {
  const pages: typeof PAGES = { ...PAGES, 3: ['Kit 5', 'Kit 6'], 4: ['Kit 7'] };
  let page2Requests = 0;
  getPage.mockImplementation(async page => {
    // The first page of the second reading has already said there are 6.
    if (page === 2 && ++page2Requests === 2) server.kits = 7;
    return pages[page];
  });
  openLibrary();
  await screen.findByRole('list', { name: 'Projects' });

  server.kits = 6;
  await scrollToEnd();
  await screen.findByText('7 projects');
  await scrollToEnd();
  await screen.findByText('Kit 6');
  await scrollToEnd();

  await screen.findByText('Kit 7');
  expect(shownKits()).toHaveLength(7);
  expect(getPage.mock.calls.flat()).toStrictEqual([1, 2, 1, 2, 3, 4]);
});

it('reads the list again only once when its pages never agree', async () => {
  // Page 2 always repeats a kit from page 1. Replies take a moment, so each request is seen loading.
  getPage.mockImplementation(async page => {
    await new Promise(resolve => setTimeout(resolve, 5));
    return page === 2 ? ['Kit 2', 'Kit 3'] : PAGES[page];
  });
  openLibrary();
  await screen.findByRole('list', { name: 'Projects' });

  await scrollToEnd();
  await screen.findByText('Kit 3');
  // Long enough for several more reads, if there were any.
  const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 100)));
  await settle();
  await scrollToEnd();
  await screen.findByText('Kit 5');
  await settle();

  expect(shownKits()).toStrictEqual(['Kit 1', 'Kit 2', 'Kit 3', 'Kit 5']);
  expect(getPage.mock.calls.flat()).toStrictEqual([1, 2, 1, 2, 3]);
});

it('asks again for a page that was on its way when a kit changed', async () => {
  let sendOldPage2: (kits: string[]) => void = () => {};
  getPage.mockImplementation(page =>
    page === 2 ? new Promise(resolve => (sendOldPage2 = resolve)) : Promise.resolve(PAGES[page])
  );
  const queryClient = openLibrary();
  await screen.findByRole('list', { name: 'Projects' });
  await scrollToEnd();

  // Kit 1 leaves the list, so every kit after it moves up one place.
  getPage.mockImplementation(async page => (page === 1 ? ['Kit 2', 'Kit 3'] : ['Kit 4', 'Kit 5']));
  void queryClient.invalidateQueries({ queryKey: queryKeys.projects.lists() });
  await screen.findByText('Kit 3');
  await act(async () => sendOldPage2(PAGES[2]));

  await screen.findByText('Kit 5');
  expect(shownKits()).toStrictEqual(['Kit 2', 'Kit 3', 'Kit 4', 'Kit 5']);
});

it('keeps loading when a fast scroll reports the end leaving and returning together', async () => {
  openLibrary();
  await screen.findByRole('list', { name: 'Projects' });
  expect(getPage.mock.calls).toStrictEqual([[1]]);

  await scrollToEnd(false);

  await screen.findByText('Kit 4');
  expect(shownKits()).toStrictEqual(['Kit 1', 'Kit 2', 'Kit 3', 'Kit 4']);
});

it('keeps the shown kits when a later page fails and loads it on retry', async () => {
  getPage.mockImplementation(async page => {
    if (page === 2) throw new Error('The connection dropped');
    return PAGES[page];
  });
  openLibrary();
  await screen.findByRole('list', { name: 'Projects' });
  await scrollToEnd();
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your projects');
  expect(shownKits()).toStrictEqual(['Kit 1', 'Kit 2']);

  getPage.mockClear().mockImplementation(async page => PAGES[page]);
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('Kit 3')).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(getPage.mock.calls).toStrictEqual([[2]]);
});

it('stops loading and offers a retry when reading a changed list again fails', async () => {
  // A kit is added before page 2 is asked for, so page 2 repeats Kit 2.
  const CHANGED: Record<number, string[]> = {
    1: ['Kit 0', 'Kit 1'],
    2: ['Kit 2', 'Kit 3'],
    3: ['Kit 4', 'Kit 5'],
  };
  openLibrary();
  await screen.findByRole('list', { name: 'Projects' });
  server.kits = 6;
  let failReread: (error: Error) => void = () => {};
  getPage
    .mockClear()
    .mockImplementation(page =>
      page === 1
        ? new Promise((_resolve, reject) => (failReread = reject))
        : Promise.resolve(CHANGED[page])
    );
  await scrollToEnd();
  await screen.findByText('Kit 3');
  // Page 3 is wanted while the list is being read again.
  await scrollToEnd();
  await act(async () => failReread(new Error('offline')));

  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your projects');
  expect(getPage.mock.calls).not.toContainEqual([3]);

  getPage.mockImplementation(async page => CHANGED[page]);
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

  await screen.findByText('Kit 5');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(shownKits()).toStrictEqual(['Kit 0', 'Kit 1', 'Kit 2', 'Kit 3', 'Kit 4', 'Kit 5']);
});

it('brings back every kit that was loaded when returning from a kit', async () => {
  openLibrary();
  await screen.findByRole('list', { name: 'Projects' });
  await scrollToEnd();
  await screen.findByText('Kit 4');
  await scrollToEnd();
  await screen.findByText('Kit 5');

  await userEvent.click(screen.getByRole('link', { name: /Kit 5/ }));
  await userEvent.click(await screen.findByRole('button', { name: 'Back' }));

  await screen.findByText('Kit 5');
  expect(shownKits()).toStrictEqual(['Kit 1', 'Kit 2', 'Kit 3', 'Kit 4', 'Kit 5']);
});

// Kit 1 leaves the list, so every kit after it moves up one place.
const MOVED_UP: Record<number, string[]> = { 1: ['Kit 2', 'Kit 3'], 2: ['Kit 4', 'Kit 5'] };

it('refreshes later pages that are not on screen when the list is pulled down', async () => {
  openLibrary();
  await screen.findByRole('list', { name: 'Projects' });
  await scrollToEnd();
  await screen.findByText('Kit 4');
  await userEvent.click(screen.getByRole('link', { name: /Kit 4/ }));
  // A new visit starts with one page on screen.
  await userEvent.click(await screen.findByRole('button', { name: 'Library' }));
  await screen.findByText('Kit 2');
  await act(async () => {});
  expect(shownKits()).toStrictEqual(['Kit 1', 'Kit 2']);

  getPage.mockImplementation(async page => MOVED_UP[page] ?? []);
  await pullToRefresh();
  await scrollToEnd();

  await screen.findByText('Kit 5');
  expect(shownKits()).toStrictEqual(['Kit 2', 'Kit 3', 'Kit 4', 'Kit 5']);
});

it('refreshes the whole list when it is pulled down while a later page is loading', async () => {
  openLibrary();
  await screen.findByRole('list', { name: 'Projects' });
  getPage.mockImplementation(() => new Promise(() => {}));
  await scrollToEnd();

  getPage.mockImplementation(async page => MOVED_UP[page] ?? []);
  await pullToRefresh();

  await screen.findByText('Kit 5');
  expect(shownKits()).toStrictEqual(['Kit 2', 'Kit 3', 'Kit 4', 'Kit 5']);
});

it('shows a change made in a kit while the list behind it was still refreshing', async () => {
  const queryClient = openLibrary();
  await screen.findByRole('list', { name: 'Projects' });
  await scrollToEnd();
  await screen.findByText('Kit 4');
  let sendOldPage2: (kits: string[]) => void = () => {};
  getPage.mockImplementation(page =>
    page === 2 ? new Promise(resolve => (sendOldPage2 = resolve)) : Promise.resolve(PAGES[page])
  );
  await act(async () => void queryClient.refetchQueries({ type: 'active' }));
  await userEvent.click(screen.getByRole('link', { name: /Kit 4/ }));
  await screen.findByRole('button', { name: 'Back' });

  getPage.mockImplementation(async page => MOVED_UP[page] ?? []);
  await act(() => queryClient.invalidateQueries({ queryKey: queryKeys.projects.lists() }));
  await act(async () => sendOldPage2(PAGES[2]));
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));

  await screen.findByText('Kit 5');
  expect(shownKits()).toStrictEqual(['Kit 2', 'Kit 3', 'Kit 4', 'Kit 5']);
});

it('stops asking for pages when the list closes', async () => {
  const queryClient = openLibrary();
  await screen.findByRole('list', { name: 'Projects' });
  await scrollToEnd();
  await screen.findByText('Kit 4');
  let sendPage1: (kits: string[]) => void = () => {};
  getPage.mockClear().mockImplementation(() => new Promise(resolve => (sendPage1 = resolve)));
  await act(async () => void queryClient.refetchQueries({ type: 'active' }));

  await userEvent.click(screen.getByRole('link', { name: /Kit 4/ }));
  await screen.findByRole('button', { name: 'Back' });
  expect(signals.at(-1)?.aborted).toBe(true);
  await act(async () => sendPage1(PAGES[1]));

  expect(getPage.mock.calls).toStrictEqual([[1]]);
});

it('shows a wide table column whose values are all on later pages', async () => {
  // The check for each column asks for one kit that has a value, and gets one here.
  stubWideScreen();
  openLibrary('table');

  // The loading table has every heading, so wait for a kit.
  await screen.findAllByText('Kit 1');
  expect(screen.getByRole('columnheader', { name: 'Company' })).toBeInTheDocument();
});

it('keeps the loaded kits offline when a wide table becomes narrow behind a kit', async () => {
  const makeNarrow = stubWideScreen();
  openLibrary('table');
  await screen.findAllByText('Kit 1');
  await scrollToEnd();
  await screen.findAllByText('Kit 4');
  await userEvent.click(screen.getAllByText('Kit 4')[0]);
  await screen.findByRole('button', { name: 'Back' });

  makeNarrow();
  getPage.mockRejectedValue(new Error('offline'));
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));

  expect(await screen.findByText('Could not load your projects')).toBeVisible();
  for (const kit of ['Kit 1', 'Kit 2', 'Kit 3', 'Kit 4']) {
    expect(screen.getAllByText(kit)[0]).toBeVisible();
  }
});

it('lists every kit at once in the iPad sidebar', async () => {
  // jsdom does not scroll.
  Element.prototype.scrollIntoView = () => {};
  const fullPage = Array.from({ length: 100 }, (_, index) => `Kit ${index + 1}`);
  getPage.mockImplementation(async page => (page === 1 ? fullPage : ['Kit 101']));
  renderWithProviders(<ProjectLibrary userId="owner" projectId="Kit101" />);

  expect(await screen.findByRole('link', { current: 'page' })).toHaveAccessibleName(/Kit 101/);
  expect(screen.getAllByRole('link')).toHaveLength(101);
});
