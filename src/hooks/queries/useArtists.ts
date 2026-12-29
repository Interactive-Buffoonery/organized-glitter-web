import { useQuery } from '@tanstack/react-query';
import { artistsOptions } from './shared/queryOptionsFactory';
import { useAuth } from '@/hooks/useAuth';

export const useArtists = () => {
  const { user } = useAuth();
  return useQuery(artistsOptions(user?.id || ''));
};
