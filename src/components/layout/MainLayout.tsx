import { mobile, usePreviewRefresh } from '@/preview/mobile';
import React, { memo } from 'react';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import BottomNavigation from './BottomNavigation';
import { useAuth } from '@/hooks/useAuth';
import { useBodyClass } from '@/hooks/useBodyClass';
import { useMobileDevice } from '@/hooks/use-mobile';
import LoadingState from '@/components/projects/LoadingState';
import { cn } from '@/lib/utils';

interface MainLayoutProps {
  children: React.ReactNode;
  currentPage?: string;
  showLoader?: boolean;
  hideNav?: boolean;
  hideFooter?: boolean;
  authPending?: boolean;
  rootClassName?: string;
}

function PreviewRefresh() {
  usePreviewRefresh();
  return null;
}

const MainLayout = memo(
  ({
    children,
    currentPage = '',
    showLoader = false,
    hideNav = false,
    hideFooter = false,
    authPending = false,
    rootClassName,
  }: MainLayoutProps) => {
    const { user, isLoading } = useAuth();
    const { isMobile } = useMobileDevice();

    const isLoggedIn = !!user;
    const showBottomNav = !authPending && isLoggedIn && (mobile || isMobile);
    const reserveBottomNavSpace = (isLoggedIn || authPending) && (mobile || isMobile);
    useBodyClass(
      'browser-page-tint',
      !mobile && (!hideNav || currentPage === 'Library' || currentPage === 'Overview')
    );
    const rootLayoutClassName = cn(
      'aurora-bg flex flex-1 flex-col',
      hideNav && 'site-header-safe-area',
      rootClassName
    );
    const skipLink = (
      <a
        href="#main-content"
        className="focus:bg-background focus:text-foreground focus:ring-ring focus:ring-offset-background sr-only fixed top-4 left-4 z-50 rounded-md px-4 py-2 text-sm font-semibold shadow-lg focus:not-sr-only focus:ring-2 focus:ring-offset-2 focus:outline-none"
      >
        Skip to content
      </a>
    );

    if (isLoading && showLoader) {
      return (
        <div className={rootLayoutClassName}>
          {skipLink}
          {!hideNav && <SiteHeader currentPage={currentPage} authPending={authPending} />}
          <main id="main-content" tabIndex={-1} className="flex-grow">
            <LoadingState />
          </main>
        </div>
      );
    }

    return (
      <div className={rootLayoutClassName}>
        {skipLink}
        {mobile && <PreviewRefresh />}
        {!hideNav && <SiteHeader currentPage={currentPage} authPending={authPending} />}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-grow"
          style={
            reserveBottomNavSpace ? { paddingBottom: 'var(--bottom-nav-total-height)' } : undefined
          }
        >
          {children}
        </main>
        {!authPending && !hideFooter && !showBottomNav && <SiteFooter currentPage={currentPage} />}
        {showBottomNav && <BottomNavigation />}
      </div>
    );
  }
);

MainLayout.displayName = 'MainLayout';

export default MainLayout;
