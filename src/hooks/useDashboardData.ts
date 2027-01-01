import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useProjects } from '@/hooks/queries/useProjects';
import { FilterState } from '@/contexts/FilterContext';
import { useMetadata } from '@/contexts/MetadataContext';
import { toProjectFilterCriteria } from '@/services/pocketbase/projectQueryBuilder';

// Going back to a visit draws as many kits as it had, so its scroll position still exists.
const visits = new Map<string, { listKey: string; pages: number }>();

export const useDashboardData = (userId: string | undefined, filters: FilterState) => {
  const { companies, artists } = useMetadata();
  const criteria = useMemo(() => toProjectFilterCriteria(filters), [filters]);
  const { key: visit } = useLocation();
  const listKey = JSON.stringify([criteria, filters.sortField, filters.sortDirection]);
  const [list, setList] = useState(() => visits.get(visit) ?? { listKey, pages: 1 });
  if (list.listKey !== listKey) setList({ listKey, pages: 1 });
  useEffect(() => {
    visits.set(visit, list);
  }, [visit, list]);
  const loadMore = useCallback(
    () => setList({ listKey: list.listKey, pages: list.pages + 1 }),
    [list]
  );
  const { more, ...projectsQuery } = useProjects(
    {
      userId,
      checkTableColumns: filters.viewType === 'table',
      filters: criteria,
      sortField: filters.sortField,
      sortDirection: filters.sortDirection,
      currentPage: filters.currentPage,
      pageSize: filters.pageSize,
      pages: list.pages,
    },
    companies,
    artists
  );

  return {
    tableColumns: projectsQuery.data?.tableColumns,
    projects: projectsQuery.data?.projects || [],
    totalItems: projectsQuery.data?.totalItems || 0,
    totalPages: projectsQuery.data?.totalPages || 0,
    isLoadingProjects: projectsQuery.isLoading,
    isFetchingProjects: projectsQuery.isFetching,
    isSuccessProjects: projectsQuery.isSuccess,
    isPlaceholderProjects: projectsQuery.isPlaceholderData,
    errorProjects: projectsQuery.error,
    refetchProjects: projectsQuery.refetch,
    moreProjects: { ...more, loadMore },
  };
};
