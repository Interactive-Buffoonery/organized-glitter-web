import { Link, useLocation } from 'react-router-dom';
import { House, LibraryBig, NotebookPen, Search, Settings, Shuffle } from 'lucide-react';
import { MobileAccountMenu } from '@/components/layout/MobileAccountMenu';
import type { AvatarConfig } from '@/types/avatar';
import { isNavigationItemActive } from '@/components/layout/navItems';
import { useBodyClass } from '@/hooks/useBodyClass';
import { useAuth } from '@/hooks/useAuth';
import { useMobileDevice } from '@/hooks/use-mobile';
import './sidebar.css';
import { feedback, mobile } from './mobile';

const tabs = [
  ['/overview', 'Home', House],
  ['/dashboard', 'Library', LibraryBig],
  ['/notes', 'Notes', NotebookPen],
  ['/search', 'Search', Search],
] as const;

const sidebarItems = [
  ...tabs,
  ['/randomizer', 'Randomizer', Shuffle],
  ['/profile', 'Settings', Settings],
] as const;

export function TabBar({ avatarConfig }: { avatarConfig: AvatarConfig }) {
  const { pathname } = useLocation();
  const { width, height } = useMobileDevice();
  const sidebar = (mobile && width >= 1024) || (width >= 744 && width < 1024 && height >= 540);
  useBodyClass('has-sidebar', sidebar);
  const { user } = useAuth();

  return (
    <nav
      aria-label={sidebar ? 'Sidebar' : 'Bottom navigation'}
      className={sidebar ? 'preview-sidebar' : mobile ? 'preview-tabs' : 'web-tabs'}
    >
      {(sidebar ? sidebarItems : tabs).map(([path, label, Icon]) => (
        <Link
          key={path}
          to={path}
          aria-current={isNavigationItemActive(path, pathname) ? 'page' : undefined}
          onClick={event => {
            feedback('selection');
            if (pathname === path) {
              event.preventDefault();
              window.scrollTo({
                top: 0,
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
                  ? 'instant'
                  : 'smooth',
              });
              if (path === '/search')
                document.querySelector<HTMLInputElement>('#library-search')?.focus();
            }
          }}
        >
          <Icon aria-hidden size={22} strokeWidth={2} />
          {label}
        </Link>
      ))}
      <MobileAccountMenu
        avatarConfig={avatarConfig}
        userName={user?.name || user?.username}
        userEmail={user?.email}
        triggerVariant="more"
        currentPage={sidebar && ['/profile', '/randomizer'].includes(pathname) ? '' : pathname}
      />
    </nav>
  );
}
