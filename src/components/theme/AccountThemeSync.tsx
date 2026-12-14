import { mobile } from '@/preview/mobile';
import { matchPath, useLocation } from 'react-router-dom';
import { APP_ROUTES } from '@/components/routing/routeDefinitions';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useTheme } from 'next-themes';

import { useAuth } from '@/hooks/useAuth';
import { useUserProfileQuery } from '@/hooks/queries/useUserProfileQuery';
import { resolveThemePreference } from '@/lib/theme';

export function AccountThemeSync() {
  const { user, isLoading: authLoading } = useAuth();
  const { setTheme } = useTheme();
  const blogPage = document.getElementById('blog-navigation-root') !== null;
  const { data: profileData } = useUserProfileQuery(user?.id, {
    refetchOnWindowFocus: blogPage ? 'always' : true,
  });
  const { pathname } = useLocation();
  const page = APP_ROUTES.find(route => matchPath(route.path, pathname));
  const usesPalette =
    page && (page.protected || ['/', '/about', '/links', '/privacy', '/terms'].includes(page.path));
  const palette =
    mobile && !user?.id
      ? 'lilac-dusk'
      : (usesPalette || blogPage) && user?.id && profileData?.id === user.id
        ? profileData.palette
        : undefined;

  useLayoutEffect(() => {
    if (!palette || palette === 'berry-cream') return;
    const root = document.documentElement;
    root.dataset.palette = palette;
    return () => {
      delete root.dataset.palette;
    };
  }, [palette]);

  const lastAppliedUserThemeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user?.id) {
      if (mobile && !authLoading) setTheme('system');
      lastAppliedUserThemeRef.current = null;
      return;
    }

    if (authLoading || !profileData) {
      return;
    }

    const accountTheme = resolveThemePreference(profileData.themePreference);
    const syncKey = `${user.id}:${accountTheme}`;

    if (lastAppliedUserThemeRef.current === syncKey) {
      return;
    }

    lastAppliedUserThemeRef.current = syncKey;
    setTheme(accountTheme);
  }, [authLoading, profileData, setTheme, user?.id]);

  return null;
}
