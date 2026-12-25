import { useCallback } from 'react';
import { logger } from '@/utils/logger';
import { useAuth } from './useAuth';
import { useRemoveAvatarMutation } from './mutations/useAvatarMutations';

export function useAvatar() {
  const { user } = useAuth();
  const removeAvatarMutation = useRemoveAvatarMutation();

  const revertToInitials = useCallback(async () => {
    if (!user?.id) {
      throw new Error('User ID is required for avatar revert');
    }

    try {
      await removeAvatarMutation.mutateAsync({
        userId: user.id,
      });

      logger.info('Avatar reverted to initials successfully');
    } catch (error) {
      logger.error('Failed to revert avatar to initials:', error);
      throw error;
    }
  }, [user, removeAvatarMutation]);

  return {
    revertToInitials,
  };
}
