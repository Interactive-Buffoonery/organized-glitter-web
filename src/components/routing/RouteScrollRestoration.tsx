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
  const libraryFocus = useRef(new Map<string, string>());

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
      if (leaving.pathname === '/dashboard' && focused?.id.startsWith('library-item-')) {
        libraryFocus.current.set(leaving.key, focused.id);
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
    if (saved === undefined && (location.hash || from.pathname === location.pathname)) return;
    const top = saved ?? 0;
    let focusId = action === 'POP' ? libraryFocus.current.get(location.key) : undefined;
    const restore = () => {
      if (window.scrollY !== top) window.scrollTo({ top, behavior: 'instant' });
      if (!focusId || document.activeElement !== document.body) return;
      const target = document.getElementById(focusId);
      if (target?.getClientRects().length) {
        target.focus({ preventScroll: true });
        focusId = undefined;
      }
    };
    restore();
    if (top === 0 && !focusId) return;

    // Loading views can grow, shrink, and grow again as route data arrives.
    const observer = new ResizeObserver(restore);
    const stop = () => {
      observer.disconnect();
      for (const event of interactions) window.removeEventListener(event, stop, true);
    };
    const interactions = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    observer.observe(document.body);
    for (const event of interactions)
      window.addEventListener(event, stop, { capture: true, passive: true });
    return stop;
  }, [action, location]);
  return null;
}
