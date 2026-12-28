import { mobile } from '@/preview/mobile';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { getFileUrl } from '@/lib/pocketbase';
import type { ArtistListItem } from '@/services/pocketbase/artists.service';
import type { CompanyListItem } from '@/services/pocketbase/companies.service';
import { projectsService } from '@/services/pocketbase/projects.service';
import type { ProjectQueryResult } from '@/types/projectFilters';
import { queryKeys, type ProjectQueryParams } from './queryKeys';
import { queryFreshness } from './shared/queryUtils';

/** The website loads one page. The app keeps adding pages to one list. */
function projectListOptions(userId: string, params: ProjectQueryParams) {
  const load = (page: number, signal?: AbortSignal) =>
    projectsService.getProjects({
      filters: { ...params.filters, userId },
      // The first page answers this for the whole list.
      checkTableColumns: params.checkTableColumns === true && page === params.currentPage,
      sort: { field: params.sortField, direction: params.sortDirection },
      page,
      skipTotal: mobile && params.allPages === true,
      pageSize: params.pageSize,
      signal,
      expand: { tags: false, company: false, artist: false, user: false },
    });

  const loadAll = async (signal: AbortSignal): Promise<ProjectQueryResult> => {
    const first = await load(1, signal);
    const items = new Map(first.projects.map(item => [item.id, item]));
    let result = first;
    for (let page = 2; page <= result.totalPages; page++) {
      signal.throwIfAborted();
      result = await load(page, signal);
      for (const item of result.projects) items.set(item.id, item);
    }
    return { ...first, projects: [...items.values()], totalPages: 1, totalItems: items.size };
  };

  return infiniteQueryOptions({
    queryKey: queryKeys.projects.list(userId, params),
    enabled: !!userId,
    ...queryFreshness('interactive'),
    initialPageParam: params.currentPage,
    queryFn: async (context): Promise<ProjectQueryResult> => {
      const { client, queryKey, pageParam } = context;
      if (!mobile) return load(pageParam);
      // Reading the signal stops the request when the list closes. A refresh left running
      // there would hide a later change, because its older reply counts as up to date.
      const { signal } = context;
      const request = () => (params.allPages ? loadAll(signal) : load(pageParam, signal));
      const query = client.getQueryCache().find({ queryKey, exact: true });
      if (!query || query.state.data !== undefined) return request();
      // Refreshing a list that is still on its first request reuses that request, which
      // can be older than the change behind the refresh. Ask again when that happens.
      let result: ProjectQueryResult;
      do {
        signal.throwIfAborted();
        query.setState({ isInvalidated: false });
        result = await request();
      } while (query.state.isInvalidated);
      return result;
    },
    getNextPageParam: (last, _pages, page) =>
      mobile && page < last.totalPages ? page + 1 : undefined,
  });
}

// Only this width shows the table columns that can be hidden when no kit uses them.
const WIDE_TABLE = '(min-width: 1024px)';

function subscribeToWideTable(onChange: () => void) {
  const query = window.matchMedia(WIDE_TABLE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** The app keeps one continuous list, so it asks for the first `pages` pages instead of one. */
export function useProjects(
  {
    userId,
    filters,
    sortField,
    sortDirection,
    currentPage,
    checkTableColumns,
    pageSize,
    allPages,
    pages = 1,
  }: ProjectQueryParams & {
    userId: string | undefined;
    pages?: number;
  },
  companies: CompanyListItem[],
  artists: ArtistListItem[]
) {
  const queryClient = useQueryClient();
  const wideTable = useSyncExternalStore(
    subscribeToWideTable,
    () => window.matchMedia(WIDE_TABLE).matches
  );
  const checkColumns = mobile ? (checkTableColumns && wideTable) || undefined : checkTableColumns;
  const params = useMemo(
    () => ({
      filters,
      sortField,
      sortDirection,
      currentPage: mobile ? 1 : currentPage,
      pageSize: mobile ? 100 : pageSize,
      checkTableColumns: checkColumns,
      allPages,
    }),
    [filters, sortField, sortDirection, currentPage, pageSize, checkColumns, allPages]
  );
  const options = projectListOptions(userId ?? '', params);

  // Names can change while the underlying page and its relation IDs stay fresh.
  const select = useMemo(() => {
    const companyNames = new Map(companies.map(company => [company.id, company.name]));
    const artistNames = new Map(artists.map(artist => [artist.id, artist.name]));
    return ({ pages: loaded }: InfiniteData<ProjectQueryResult>) => {
      const shown = loaded.slice(0, pages);
      // A kit can move to another page between requests, so keep only one of each.
      const projects = new Map(
        shown.flatMap(page => page.projects).map(project => [project.id, project])
      );
      const kits = loaded.flatMap(page => page.projects);
      const unique = new Set(kits.map(kit => kit.id)).size;
      // Kits can be added while the list loads, so the newest page knows the total best.
      const { totalItems, totalPages } = loaded[loaded.length - 1];
      const allLoaded = loaded.length >= totalPages;
      return {
        ...loaded[0],
        totalItems,
        totalPages,
        shownPages: shown.length,
        // A kit that is added or changes place between requests repeats one kit or hides another.
        pagesDisagree:
          unique < kits.length ||
          (allLoaded && unique !== totalItems) ||
          loaded.some(page => page.totalItems !== totalItems),
        projects: Array.from(projects.values(), project => ({
          ...project,
          company: project.companyId ? companyNames.get(project.companyId) : undefined,
          artist: project.artistId ? artistNames.get(project.artistId) : undefined,
          imageUrl: project.imageUrl
            ? getFileUrl(
                { id: project.id, collectionName: 'projects' },
                project.imageUrl,
                '600x400'
              )
            : undefined,
        })),
      };
    };
  }, [companies, artists, pages]);

  const query = useInfiniteQuery({
    ...options,
    select,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === options.queryKey[2] ? previous : undefined,
    // The wide table keeps its own copy of the same kits. Show that copy when the width changes
    // while a kit is open, and refresh it.
    ...(mobile && {
      initialData: () =>
        queryClient.getQueryData(
          projectListOptions(userId ?? '', {
            ...params,
            checkTableColumns: checkColumns ? undefined : true,
          }).queryKey
        ),
      initialDataUpdatedAt: 0,
    }),
  });

  const hasNextPage = !mobile && currentPage < (query.data?.totalPages ?? 0);
  const canPrefetch = hasNextPage && !query.isPlaceholderData && !query.isFetching;
  useEffect(() => {
    if (!userId || !canPrefetch) return;
    void queryClient.prefetchInfiniteQuery(
      projectListOptions(userId, { ...params, currentPage: params.currentPage + 1 })
    );
  }, [queryClient, userId, params, canPrefetch]);

  const {
    data,
    fetchNextPage,
    hasNextPage: canFetchMore,
    isFetching,
    isFetchNextPageError,
  } = query;
  const { refetch } = query;
  const pagesDisagree = mobile && !!data?.pagesDisagree && !query.isPlaceholderData;
  // Adding pages to a list that could not be read again would leave a kit out.
  const loadMoreFailed = isFetchNextPageError || (pagesDisagree && query.isError);
  const reread = useRef<typeof params>(undefined);
  useEffect(() => {
    // Read the list again once. If it still disagrees, wait until it has agreed again.
    if (!pagesDisagree) reread.current = undefined;
    else if (!isFetching && !isFetchNextPageError && reread.current !== params) {
      reread.current = params;
      void refetch();
    }
  }, [pagesDisagree, isFetching, isFetchNextPageError, params, refetch]);

  const hasMore = mobile && !!data && !query.isPlaceholderData && data.shownPages < data.totalPages;
  const needsPage = hasMore && data.shownPages < pages;
  const fetchMore = needsPage && canFetchMore && !isFetching && !loadMoreFailed;
  // Runs after every render: a refresh can start and finish between two renders, which leaves
  // every value here the same while the page it replaced still has to be asked for.
  useEffect(() => {
    // Joining a refresh that has just started keeps it. Replacing it would lose its changes.
    if (fetchMore) void fetchNextPage({ cancelRefetch: false });
  });

  return {
    data: useMemo(() => (mobile && data ? { ...data, totalPages: 1 } : data), [data]),
    // A failed later page has its own message below the kits already shown.
    error: loadMoreFailed ? null : query.error,
    isError: query.isError && !loadMoreFailed,
    isFetching: isFetching && !query.isFetchingNextPage,
    isLoading: query.isLoading,
    isPlaceholderData: query.isPlaceholderData,
    isSuccess: query.isSuccess || loadMoreFailed,
    refetch,
    more: {
      hasMore,
      isLoading: needsPage && !loadMoreFailed,
      isError: loadMoreFailed,
      retry: () =>
        void (isFetchNextPageError ? fetchNextPage({ cancelRefetch: false }) : refetch()),
    },
  };
}
