import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { CompaniesService } from '@/services/pocketbase/companies.service';
import { queryKeys } from './queryKeys';
import { userScopedQueryOptions } from './shared/queryUtils';

export function useCompanyProjectCounts(hasCompanies: boolean) {
  const { user, isAuthenticated } = useAuth();
  const userId = isAuthenticated && hasCompanies ? (user?.id ?? '') : '';

  return useQuery({
    ...userScopedQueryOptions({
      queryKey: queryKeys.stats.companyProjectCounts(userId),
      queryFn: () => CompaniesService.getProjectCounts(),
      userId,
      freshness: 'frequent',
    }),
    refetchOnMount: 'always',
    retry: false,
  });
}
