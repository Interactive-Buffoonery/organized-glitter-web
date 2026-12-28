import { mobile } from '@/preview/mobile';
/**
 * Bottom navigation bar component for mobile and tablet devices
 * @author @serabi
 * @created 2025-07-29
 */

import { TabBar } from '@/preview/TabBar';
import { memo } from 'react';
import { useMobileDevice } from '@/hooks/use-mobile';
import { useBodyClass } from '@/hooks/useBodyClass';
import { useAuth } from '@/hooks/useAuth';

import { resolveFileUrl } from '@/lib/pocketbase';
import { createAvatarConfig } from '@/utils/image/avatarUtils';
const BottomNavigation = memo(() => {
  const { user } = useAuth();

  const { isMobile } = useMobileDevice();

  const show = mobile || isMobile;
  useBodyClass('has-bottom-nav', show);

  // Only show on mobile and tablet devices (< 1024px)
  if (!show) {
    return null;
  }

  const avatarConfig = createAvatarConfig({
    avatar_url: user?.avatar ? resolveFileUrl('users', user.id, user.avatar) : null,
    email: user?.email,
    username: user?.name || user?.username,
  });

  return <TabBar avatarConfig={avatarConfig} />;
});

BottomNavigation.displayName = 'BottomNavigation';

export default BottomNavigation;
