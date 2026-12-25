import { mobile } from '@/preview/mobile';
import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getFileUrl } from '@/lib/pocketbase';
import type { ArtistListItem } from '@/services/pocketbase/artists.service';
import type { CompanyListItem } from '@/services/pocketbase/companies.service';
import { projectsService } from '@/services/pocketbase/projects.service';
import type { ProjectQueryResult } from '@/types/projectFilters';
import { queryKeys, type ProjectQueryParams } from './queryKeys';
import { userScopedQueryOptions } from './shared/queryUtils';

function projectListOptions(userId: string, params: ProjectQueryParams) {
  return userScopedQueryOptions({
    userId,
    queryKey: queryKeys.projects.list(userId, params),
    freshness: 'interactive',
    queryFn: async () => {
      const load = (page: number) =>
        projectsService.getProjects({
          filters: { ...params.filters, userId },
          checkTableColumns: params.checkTableColumns === true && !mobile,
          sort: { field: params.sortField, direction: params.sortDirection },
          page,
          skipTotal: mobile,
          pageSize: mobile ? 100 : params.pageSize,
          expand: { tags: false, company: false, artist: false, user: false },
        });
      if (!mobile) return load(params.currentPage);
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
        totalItemsIsEstimate: false,
      };
    },
  });
}

export function useProjects(
  {
    userId,
    filters,
    sortField,
    sortDirection,
    currentPage,
    checkTableColumns,
    pageSize,
  }: ProjectQueryParams & {
    userId: string | undefined;
  },
  companies: CompanyListItem[],
  artists: ArtistListItem[]
) {
  const queryClient = useQueryClient();
  const params = useMemo(
    () => ({ filters, sortField, sortDirection, currentPage, pageSize, checkTableColumns }),
    [filters, sortField, sortDirection, currentPage, pageSize, checkTableColumns]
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

  const hasNextPage = currentPage < (query.data?.totalPages ?? 0);
  const canPrefetch = hasNextPage && !query.isPlaceholderData && !query.isFetching;
  useEffect(() => {
    if (!userId || !canPrefetch) return;
    void queryClient.prefetchQuery(
      projectListOptions(userId, { ...params, currentPage: params.currentPage + 1 })
    );
  }, [queryClient, userId, params, canPrefetch]);

  return query;
}
