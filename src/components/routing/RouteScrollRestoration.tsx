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
    const disable = router.enableScrollRestoration(positions.current, () => window.scrollY);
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
    const restore = () => window.scrollTo({ top, behavior: 'instant' });
    restore();
    if (window.scrollY >= top) return;

    // The loading view can be shorter than the screen we are returning to.
    const observer = new ResizeObserver(() => {
      restore();
      if (window.scrollY >= top) stop();
    });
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
