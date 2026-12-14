import { mobile } from '@/preview/mobile';
import { matchPath, useLocation } from 'react-router-dom';
import { APP_ROUTES } from '@/components/routing/routeDefinitions';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useTheme } from 'next-themes';

import { useAuth } from '@/hooks/useAuth';
import { useUserProfileQuery } from '@/hooks/queries/useUserProfileQuery';
import { resolvePalette, resolveThemePreference } from '@/lib/theme';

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
  const accountPalette =
    profileData && profileData.id === user?.id
      ? profileData.palette
      : resolvePalette(user?.web_theme_palette);
  const palette = !user?.id ? 'lilac-dusk' : usesPalette || blogPage ? accountPalette : undefined;

  useLayoutEffect(() => {
    if (authLoading) return;
    const root = document.documentElement;
    if (!palette || palette === 'berry-cream') {
      delete root.dataset.palette;
      return;
    }
    root.dataset.palette = palette;
    return () => {
      delete root.dataset.palette;
    };
  }, [authLoading, palette]);

  const hadAccount = useRef(false);
  const lastAppliedUserThemeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user?.id) {
      if (hadAccount.current || (mobile && !authLoading)) setTheme('system');
      hadAccount.current = false;
      lastAppliedUserThemeRef.current = null;
      return;
    }

    hadAccount.current = true;
    if (authLoading || profileData?.id !== user.id) {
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
