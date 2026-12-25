import { useQuery } from '@tanstack/react-query';
import { UsersService } from '@/services/pocketbase/users.service';
import { resolveFileUrl } from '@/lib/pocketbase';
import { queryFreshness } from '@/hooks/queries/shared/queryUtils';
import { queryKeys } from './queryKeys';

export const useUserProfileQuery = (
  userId: string | undefined,
  options?: { refetchOnWindowFocus?: boolean | 'always' }
) => {
  return useQuery({
    queryKey: userId ? queryKeys.user.profile(userId) : ['user', 'profile', 'disabled'],
    queryFn: () => UsersService.getProfile(userId as string),
    enabled: !!userId,
    ...queryFreshness('frequent'),
    ...options,
  });
};

export const useProfileData = (userId: string | undefined) => {
  const { data: profileData, isLoading, error, refetch } = useUserProfileQuery(userId);

  const profile = profileData
    ? {
        id: profileData.id,
        email: profileData.email,
        username: profileData.username,
        name: profileData.username || profileData.email || '',
        avatarUrl: profileData.avatar
          ? resolveFileUrl('users', profileData.id, profileData.avatar)
          : null,
        avatar: profileData.avatar,
      }
    : null;

  return {
    profile,
    isLoading,
    error,
    refetch,
  };
};
