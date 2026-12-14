import { Fragment } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { House, LibraryBig, NotebookPen, Search } from 'lucide-react';
import { AddItemMenu } from '@/components/layout/AddItemMenu';
import { isNavigationItemActive } from '@/components/layout/navItems';
import { useAuth } from '@/hooks/useAuth';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { feedback } from './mobile';

const tabs = [
  ['/overview', 'Home', House],
  ['/dashboard', 'Library', LibraryBig],
  ['/notes', 'Notes', NotebookPen],
  ['/search', 'Search', Search],
] as const;

export function TabBar() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const verticals = useEnabledVerticals(user?.id);
  return (
    <nav aria-label="Bottom navigation" className="preview-tabs">
      {tabs.map(([path, label, Icon]) => (
        <Fragment key={path}>
          {path === '/notes' && <AddItemMenu placement="bottom-nav" verticals={verticals} />}
          <Link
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
        </Fragment>
      ))}
    </nav>
  );
}
