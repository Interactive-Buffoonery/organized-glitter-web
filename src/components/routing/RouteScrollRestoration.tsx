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
    const mode = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    const disable = router.enableScrollRestoration(positions.current, () => window.scrollY);
    return () => {
      disable();
      history.scrollRestoration = mode;
    };
  }, [router]);

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = location;
    if (from === location) return;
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
