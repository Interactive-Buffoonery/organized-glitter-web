import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType, type createBrowserRouter } from 'react-router-dom';

export function RouteScrollRestoration({
  router,
}: {
  router: ReturnType<typeof createBrowserRouter>;
}) {
  const location = useLocation();
  const action = useNavigationType();
  const previous = useRef(location);
  const positions = useRef<Record<string, number>>({});
  const returnFocus = useRef(new Map<string, string>());
  const pendingRestore = useRef<{ top: number; focusId?: string } | null>(null);

  useLayoutEffect(() => {
    // Browsers can commit the reloaded entry before pagehide runs.
    const storageKey = 'og-route-scroll-positions';
    try {
      const navigation = performance.getEntriesByType('navigation')[0] as
        PerformanceNavigationTiming | undefined;
      if (navigation?.type === 'reload' || navigation?.type === 'back_forward') {
        Object.assign(positions.current, JSON.parse(sessionStorage.getItem(storageKey) ?? '{}'));
      }
    } catch {
      // In-tab history still works when session storage is unavailable.
    }
    const saveOnPageHide = () => {
      positions.current[router.state.location.key] = window.scrollY;
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(positions.current));
      } catch {
        // Storage can be disabled or full.
      }
    };
    window.addEventListener('pagehide', saveOnPageHide);
    const mode = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    const disable = router.enableScrollRestoration(positions.current, () => {
      const { location: leaving } = router.state;
      const focused = document.activeElement;
      const focusPrefix =
        leaving.pathname === '/dashboard'
          ? 'library-item-'
          : leaving.pathname === '/overview'
            ? 'overview-item-'
            : leaving.pathname.startsWith('/collections')
              ? 'collection-item-'
              : undefined;
      if (focusPrefix && focused?.id.startsWith(focusPrefix)) {
        returnFocus.current.set(leaving.key, focused.id);
      }
      return window.scrollY;
    });
    return () => {
      window.removeEventListener('pagehide', saveOnPageHide);
      disable();
      history.scrollRestoration = mode;
    };
  }, [router]);

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = location;
    const saved = action === 'POP' ? positions.current[location.key] : undefined;
    // Library settings can replace the URL with the same value while the
    // returned page is still loading. Finish restoring against the new key.
    const sameUrlReplacement =
      action === 'REPLACE' &&
      from.pathname === location.pathname &&
      from.search === location.search &&
      from.hash === location.hash;
    const carried = sameUrlReplacement ? pendingRestore.current : null;
    pendingRestore.current = null;
    if (!carried && saved === undefined && (location.hash || from.pathname === location.pathname))
      return;
    const restoration = carried ?? {
      top: saved ?? 0,
      focusId: action === 'POP' ? returnFocus.current.get(location.key) : undefined,
    };
    const restore = () => {
      if (window.scrollY !== restoration.top)
        window.scrollTo({ top: restoration.top, behavior: 'instant' });
      if (!restoration.focusId || document.activeElement !== document.body) return;
      const target = document.getElementById(restoration.focusId);
      if (target?.getClientRects().length) {
        target.focus({ preventScroll: true });
        restoration.focusId = undefined;
      }
    };
    restore();
    if (restoration.top === 0 && !restoration.focusId) return;

    // Loading views can grow, shrink, and grow again as route data arrives.
    pendingRestore.current = restoration;
    const observer = new ResizeObserver(restore);
    const stop = () => {
      observer.disconnect();
      for (const event of interactions) window.removeEventListener(event, cancel, true);
    };
    const cancel = () => {
      pendingRestore.current = null;
      stop();
    };
    const interactions = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    observer.observe(document.body);
    for (const event of interactions)
      window.addEventListener(event, cancel, { capture: true, passive: true });
    return stop;
  }, [action, location]);
  return null;
}
