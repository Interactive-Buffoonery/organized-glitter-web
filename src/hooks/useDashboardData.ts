import { useMemo } from 'react';
import { useProjects } from '@/hooks/queries/useProjects';
import { FilterState } from '@/contexts/FilterContext';
import { useMetadata } from '@/contexts/MetadataContext';
import { toProjectFilterCriteria } from '@/services/pocketbase/projectQueryBuilder';

export const useDashboardData = (userId: string | undefined, filters: FilterState) => {
  const { companies, artists } = useMetadata();
  const criteria = useMemo(() => toProjectFilterCriteria(filters), [filters]);
  const projectsQuery = useProjects(
    {
      userId,
      checkTableColumns: filters.viewType === 'table',
      filters: criteria,
      sortField: filters.sortField,
      sortDirection: filters.sortDirection,
      currentPage: filters.currentPage,
      pageSize: filters.pageSize,
    },
    companies,
    artists
  );

  return {
    tableColumns: projectsQuery.data?.tableColumns,
    projects: projectsQuery.data?.projects || [],
    totalItems: projectsQuery.data?.totalItems || 0,
    totalItemsIsEstimate: projectsQuery.data?.totalItemsIsEstimate ?? false,
    totalPages: projectsQuery.data?.totalPages || 0,
    isLoadingProjects: projectsQuery.isLoading,
    isFetchingProjects: projectsQuery.isFetching,
    isSuccessProjects: projectsQuery.isSuccess,
    isPlaceholderProjects: projectsQuery.isPlaceholderData,
    errorProjects: projectsQuery.error,
    refetchProjects: projectsQuery.refetch,
  };
};
