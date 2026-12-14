import { Link, useLocation } from 'react-router-dom';
import { House, LibraryBig, NotebookPen, Search } from 'lucide-react';
import { MobileAccountMenu } from '@/components/layout/MobileAccountMenu';
import type { AvatarConfig } from '@/types/avatar';
import { isNavigationItemActive } from '@/components/layout/navItems';
import { useAuth } from '@/hooks/useAuth';
import { feedback } from './mobile';

const tabs = [
  ['/overview', 'Home', House],
  ['/dashboard', 'Library', LibraryBig],
  ['/notes', 'Notes', NotebookPen],
  ['/search', 'Search', Search],
] as const;

export function TabBar({ avatarConfig }: { avatarConfig: AvatarConfig }) {
  const { pathname } = useLocation();
  const { user } = useAuth();

  return (
    <nav aria-label="Bottom navigation" className="preview-tabs">
      {tabs.map(([path, label, Icon]) => (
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
        currentPage={pathname}
      />
    </nav>
  );
}
