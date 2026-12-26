import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

import { DeletionRecoveryBoundary } from '@/components/accountDeletion/DeletionRecoveryBoundary';
import { ProtectedLazyRoute } from '@/components/routing/ProtectedLazyRoute';
import { useAuth } from '@/hooks/useAuth';
import { useHideSplash } from '@/hooks/useAppReady';
import { useEnabledVerticals } from '@/hooks/useEnabledVerticals';
import { usePageMetadata } from '@/hooks/usePageMetadata';

import { APP_ROUTES, type RouteDef, type RouteMetadata } from './routeDefinitions';

export const VerticalRouteGate: React.FC<{
  children: React.ReactNode;
  preload?: () => void;
  requiredVertical: 'diamond_painting' | 'coloring_books';
}> = ({ children, preload, requiredVertical }) => {
  const { user } = useAuth();
  const location = useLocation();
  const { diamond_painting, coloring_books, isLoading } = useEnabledVerticals(user?.id);
  const admissionKey = JSON.stringify([user?.id, location.key, requiredVertical]);
  const trackerEnabled =
    requiredVertical === 'diamond_painting' ? diamond_painting : coloring_books;
  const [admission, setAdmission] = useState({ key: admissionKey, admitted: false });
  const alreadyAdmitted = admission.key === admissionKey && admission.admitted;
  const canAdmit = !isLoading && trackerEnabled;

  // Tracker preferences hide routes, rather than revoke access. Keep an open
  // editor mounted when another device disables its tracker.
  if (admission.key !== admissionKey || (!admission.admitted && canAdmit)) {
    setAdmission({ key: admissionKey, admitted: canAdmit });
  }
  // Hide splash while vertical access resolves, but do not complete the 30s
  // failsafe. Children (the lazy page) have not mounted yet on this branch.
  useHideSplash();

  // Load the page's file while the tracker check runs.
  useEffect(() => preload?.(), [preload]);

  if (alreadyAdmitted) {
    return <>{children}</>;
  }

  if (isLoading) {
    return (
      <div
        className="flex min-h-[40vh] items-center justify-center gap-2"
        role="status"
        aria-live="polite"
      >
        <Loader2
          className="text-muted-foreground size-8 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
        <span className="text-muted-foreground">Loading…</span>
      </div>
    );
  }

  if (requiredVertical === 'diamond_painting' && !diamond_painting) {
    if (coloring_books) {
      return <Navigate to="/dashboard?craft=coloring" replace />;
    }

    return <Navigate to="/dashboard" replace />;
  }

  if (requiredVertical === 'coloring_books' && !coloring_books) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

const PageMetadata: React.FC<{ metadata: RouteMetadata }> = ({ metadata }) => {
  usePageMetadata(metadata);

  return null;
};

const AppRouteElement: React.FC<{ route: RouteDef }> = ({ route }) => {
  const Element = route.element;
  const routeErrorBoundary =
    route.errorBoundary ?? (route.suspense && route.suspense !== 'none' ? route.path : undefined);
  const needsWrapper =
    route.protected || routeErrorBoundary || (route.suspense && route.suspense !== 'none');
  const metadata = route.pageOwnsMetadata ? null : <PageMetadata metadata={route.metadata} />;

  if (!needsWrapper) {
    return (
      <>
        {metadata}
        <Element />
      </>
    );
  }

  if (route.verticalAccess === 'diamond_painting') {
    return (
      <>
        {metadata}
        <ProtectedLazyRoute
          protected={route.protected}
          errorBoundary={routeErrorBoundary}
          errorBoundaryLabel={route.errorBoundaryLabel}
          suspense={route.suspense}
        >
          <VerticalRouteGate requiredVertical="diamond_painting" preload={Element.preload}>
            <Element />
          </VerticalRouteGate>
        </ProtectedLazyRoute>
      </>
    );
  }

  if (route.verticalAccess === 'coloring_books') {
    return (
      <>
        {metadata}
        <ProtectedLazyRoute
          protected={route.protected}
          errorBoundary={routeErrorBoundary}
          errorBoundaryLabel={route.errorBoundaryLabel}
          suspense={route.suspense}
        >
          <VerticalRouteGate requiredVertical="coloring_books" preload={Element.preload}>
            <Element />
          </VerticalRouteGate>
        </ProtectedLazyRoute>
      </>
    );
  }

  return (
    <>
      {metadata}
      <ProtectedLazyRoute
        protected={route.protected}
        errorBoundary={routeErrorBoundary}
        errorBoundaryLabel={route.errorBoundaryLabel}
        suspense={route.suspense}
      >
        <Element />
      </ProtectedLazyRoute>
    </>
  );
};

export const AppRoutes: React.FC = () => (
  <DeletionRecoveryBoundary>
    <Routes>
      {APP_ROUTES.map(r => (
        <Route key={r.path} path={r.path} element={<AppRouteElement route={r} />} />
      ))}
    </Routes>
  </DeletionRecoveryBoundary>
);
