import { useQuery } from '@tanstack/react-query';
import { allCompaniesOptions } from './shared/queryOptionsFactory';
import { useAuth } from '@/hooks/useAuth';

export const useAllCompanies = () => {
  const { user } = useAuth();
  return useQuery(allCompaniesOptions(user?.id || ''));
};
