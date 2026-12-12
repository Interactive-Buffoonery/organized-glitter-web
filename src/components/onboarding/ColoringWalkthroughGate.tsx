import { lazy, Suspense, useState } from 'react';
import { useLocation } from 'react-router-dom';
import RouteErrorBoundary from '@/components/error/RouteErrorBoundary';
import { useAuth } from '@/hooks/useAuth';

const ColoringWalkthroughDialog = lazy(() =>
  import('./ColoringWalkthroughDialog').then(module => ({
    default: module.ColoringWalkthroughDialog,
  }))
);

const ALLOWED_PATHS = new Set(['/overview', '/dashboard']);

/**
 * Auth-aware wrapper that decides whether to show the welcome walkthrough.
 * Renders nothing until auth is ready; opens the dialog once per account on
 * the main authenticated landing pages (gated by
 * `users.coloring_walkthrough_seen`).
 */
export function ColoringWalkthroughGate() {
  const { user, isAuthenticated, initialCheckComplete } = useAuth();
  const { pathname } = useLocation();

  const shouldShow =
    initialCheckComplete &&
    isAuthenticated &&
    !!user &&
    user.coloring_walkthrough_seen !== true &&
    ALLOWED_PATHS.has(pathname);

  return shouldShow ? <WelcomeTour key={user.id} /> : null;
}

function WelcomeTour() {
  const [open, setOpen] = useState(true);
  return (
    <RouteErrorBoundary routeName="Coloring walkthrough" fallback={<></>}>
      <Suspense fallback={null}>
        <ColoringWalkthroughDialog open={open} onClose={() => setOpen(false)} />
      </Suspense>
    </RouteErrorBoundary>
  );
}
