import { mobile } from '@/preview/mobile';
/**
 * Bottom navigation bar component for mobile and tablet devices
 * @author @serabi
 * @created 2025-07-29
 */

import { TabBar } from '@/preview/TabBar';
import { memo, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, LibraryBig, Shuffle } from 'lucide-react';
import { AddItemMenu } from './AddItemMenu';
import { Button } from '@/components/ui/button';
import { useMobileDevice } from '@/hooks/use-mobile';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { resolveFileUrl } from '@/lib/pocketbase';
import { createAvatarConfig } from '@/utils/image/avatarUtils';
import { createLogger } from '@/utils/logger';
import { isNavigationItemActive } from './navItems';
import { MobileAccountMenu } from './MobileAccountMenu';
import type { LucideIcon } from 'lucide-react';

interface NavigationItem {
  label: string;
  icon: LucideIcon;
  path: string;
  /** When true, apply a subtle always-on accent so the item reads as a primary action. */
  accent?: boolean;
  /** Optional override for the `Navigate to {label}` aria-label template. */
  ariaLabel?: string;
}

const NAVIGATION_ITEMS: NavigationItem[] = [
  { label: 'Overview', icon: Home, path: '/overview' },
  { label: 'Library', icon: LibraryBig, path: '/dashboard' },
  { label: 'Randomizer', icon: Shuffle, path: '/randomizer' },
];

const logger = createLogger('BottomNavigation');

const BottomNavigation = memo(() => {
  const location = useLocation();
  const { user } = useAuth();
  const verticals = useEnabledVerticals(user?.id);
  const { isMobile, isTablet } = useMobileDevice();

  const show = mobile || isMobile || isTablet;
  useEffect(() => {
    if (!show) return;
    document.body.classList.add('has-bottom-nav');
    return () => {
      document.body.classList.remove('has-bottom-nav');
    };
  }, [show]);

  // Only show on mobile and tablet devices (< 1024px)
  if (!show) {
    return null;
  }

  const handleNavClick = (targetPath: string, linkName: string) => {
    logger.info(`Bottom navigation clicked: ${linkName}`, {
      from: location.pathname,
      to: targetPath,
      linkName,
      timestamp: new Date().toISOString(),
    });
  };

  const avatarConfig = createAvatarConfig({
    avatar_url: user?.avatar ? resolveFileUrl('users', user.id, user.avatar) : null,
    email: user?.email,
    username: user?.name || user?.username,
  });

  if (mobile) return <TabBar avatarConfig={avatarConfig} />;

  return (
    <nav
      aria-label="Bottom navigation"
      className="border-border bg-background/90 fixed right-0 bottom-0 left-0 z-50 border-t-[length:var(--bottom-nav-border-width)] backdrop-blur-md"
    >
      <div className="flex h-[var(--bottom-nav-content-height)] items-center justify-around px-2 max-[22.5rem]:[&_[data-slot=button]]:px-1.5">
        {NAVIGATION_ITEMS.slice(0, 2).map(({ label, icon: Icon, path, ariaLabel }) => {
          const isActive = isNavigationItemActive(path, location.pathname);

          return (
            <Button
              key={path}
              asChild
              variant="ghost"
              className={`h-auto min-h-[44px] min-w-[44px] flex-col gap-0 rounded-xl px-3 py-2 [&_svg]:size-6 ${
                isActive
                  ? 'palette-selected bg-primary/10 hover:bg-primary/10 text-primary hover:text-primary'
                  : 'text-muted-foreground'
              }`}
            >
              <Link
                to={path}
                onClick={() => handleNavClick(path, label)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={ariaLabel ?? `Navigate to ${label}`}
              >
                <Icon className="mb-1" />
                <span className="text-xs leading-none font-medium">{label}</span>
              </Link>
            </Button>
          );
        })}

        <AddItemMenu placement="bottom-nav" verticals={verticals} onNavigate={handleNavClick} />

        {NAVIGATION_ITEMS.slice(2).map(({ label, icon: Icon, path, ariaLabel }) => {
          const isActive = isNavigationItemActive(path, location.pathname);

          return (
            <Button
              key={path}
              asChild
              variant="ghost"
              className={`h-auto min-h-[44px] min-w-[44px] flex-col gap-0 rounded-xl px-3 py-2 [&_svg]:size-6 ${
                isActive
                  ? 'palette-selected bg-primary/10 hover:bg-primary/10 text-primary hover:text-primary'
                  : 'text-muted-foreground'
              }`}
            >
              <Link
                to={path}
                onClick={() => handleNavClick(path, label)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={ariaLabel ?? `Navigate to ${label}`}
              >
                <Icon className="mb-1" />
                <span className="text-xs leading-none font-medium">{label}</span>
              </Link>
            </Button>
          );
        })}
        <MobileAccountMenu
          avatarConfig={avatarConfig}
          userName={user?.name || user?.username}
          userEmail={user?.email}
          currentPage="Bottom navigation"
          triggerVariant="bottom-nav"
        />
      </div>
      <div className="h-[var(--bottom-nav-safe-area)]" />
    </nav>
  );
});

BottomNavigation.displayName = 'BottomNavigation';

export default BottomNavigation;
