import { mobile } from '@/preview/mobile';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useQueries, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { getFileUrl } from '@/lib/pocketbase';
import type { ArtistListItem } from '@/services/pocketbase/artists.service';
import type { CompanyListItem } from '@/services/pocketbase/companies.service';
import { projectsService } from '@/services/pocketbase/projects.service';
import type { ProjectQueryResult } from '@/types/projectFilters';
import { queryKeys, type ProjectQueryParams } from './queryKeys';
import { userScopedQueryOptions } from './shared/queryUtils';

const loadList = async (userId: string, params: ProjectQueryParams) => {
  const load = (page: number) =>
    projectsService.getProjects({
      filters: { ...params.filters, userId },
      checkTableColumns: params.checkTableColumns === true,
      sort: { field: params.sortField, direction: params.sortDirection },
      page,
      // The first page's total stands in for the kits that are not loaded yet.
      skipTotal: mobile && (params.allPages === true || page > 1),
      pageSize: params.pageSize,
      expand: { tags: false, company: false, artist: false, user: false },
    });
  if (!params.allPages) return load(params.currentPage);
  const first = await load(1);
  const items = new Map(first.projects.map(item => [item.id, item]));
  let result = first;
  for (let page = 2; page <= result.totalPages; page++) {
    result = await load(page);
    for (const item of result.projects) items.set(item.id, item);
  }
  return {
    ...first,
    projects: [...items.values()],
    totalPages: 1,
    totalItems: items.size,
  };
};

function projectListOptions(userId: string, params: ProjectQueryParams) {
  return userScopedQueryOptions({
    userId,
    queryKey: queryKeys.projects.list(userId, params),
    freshness: 'interactive',
    queryFn: async ({ client, queryKey }) => {
      const query = client.getQueryCache().find({ queryKey, exact: true });
      if (!query || query.state.data !== undefined) return loadList(userId, params);
      // Refreshing a list that is still on its first request reuses that request, which
      // can be older than the change behind the refresh. Ask again when that happens.
      let result: ProjectQueryResult;
      do {
        query.setState({ isInvalidated: false });
        result = await loadList(userId, params);
      } while (query.state.isInvalidated);
      return result;
    },
  });
}

const combineLaterPages = (results: UseQueryResult<ProjectQueryResult>[]) => {
  const missing = results.findIndex(result => !result.data);
  const loaded = missing === -1 ? results : results.slice(0, missing);
  return {
    pages: loaded.flatMap(result => result.data ?? []),
    isError: results.some(result => result.isError),
    retry: () => {
      for (const result of results) if (result.isError) void result.refetch();
    },
  };
};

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
    return (page: ProjectQueryResult) => ({
      ...page,
      projects: page.projects.map(project => ({
        ...project,
        company: project.companyId ? companyNames.get(project.companyId) : undefined,
        artist: project.artistId ? artistNames.get(project.artistId) : undefined,
        imageUrl: project.imageUrl
          ? getFileUrl({ id: project.id, collectionName: 'projects' }, project.imageUrl, '600x400')
          : undefined,
      })),
    });
  }, [companies, artists]);

  const query = useQuery({
    ...options,
    select,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === options.queryKey[2] ? previous : undefined,
  });

  const hasNextPage = !mobile && currentPage < (query.data?.totalPages ?? 0);
  const canPrefetch = hasNextPage && !query.isPlaceholderData && !query.isFetching;
  useEffect(() => {
    if (!userId || !canPrefetch) return;
    void queryClient.prefetchQuery(
      projectListOptions(userId, { ...params, currentPage: params.currentPage + 1 })
    );
  }, [queryClient, userId, params, canPrefetch]);

  const totalPages = query.data?.totalPages;
  const laterPages = useQueries({
    queries: Array.from(
      { length: mobile ? Math.max(0, Math.min(pages, totalPages ?? pages) - 1) : 0 },
      (_, index) => ({
        ...projectListOptions(userId ?? '', {
          ...params,
          currentPage: index + 2,
          checkTableColumns: undefined,
        }),
        select,
      })
    ),
    combine: combineLaterPages,
  });
  const loadedPages = laterPages.pages.length + 1;
  const hasMore =
    mobile && !query.isPlaceholderData && totalPages !== undefined && loadedPages < totalPages;

  const data = useMemo(() => {
    if (!mobile || !query.data) return query.data;
    // A kit can move to another page between requests, so keep only one of each.
    const projects = new Map(
      [query.data, ...laterPages.pages].flatMap(page => page.projects).map(kit => [kit.id, kit])
    );
    return {
      ...query.data,
      projects: [...projects.values()],
      totalPages: 1,
    };
  }, [query.data, laterPages.pages]);

  return {
    data,
    error: query.error,
    isError: query.isError,
    isFetching: query.isFetching,
    isLoading: query.isLoading,
    isPlaceholderData: query.isPlaceholderData,
    isSuccess: query.isSuccess,
    refetch: query.refetch,
    more: {
      hasMore,
      isLoading: hasMore && loadedPages < pages && !laterPages.isError,
      isError: laterPages.isError,
      retry: laterPages.retry,
    },
  };
}
