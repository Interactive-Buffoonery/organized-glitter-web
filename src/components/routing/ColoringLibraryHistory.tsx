import { useCallback, useLayoutEffect, useRef, type ReactNode } from 'react';
import { matchPath, useLocation, useNavigationType, type Location } from 'react-router-dom';

import { ColoringLibraryReturnContext } from '@/pages/coloringBookNavigation';

interface LibraryEntry {
  index: number;
  key: string;
  path: string;
}

interface Entry {
  index: number;
  key: string;
  pathname: string;
  path: string;
  library: LibraryEntry | null;
}

const storageKey = 'og-coloring-library-history';
const getPath = ({ pathname, search }: Location) => `${pathname}${search}`;
const getBookId = (pathname: string) => matchPath('/coloring/:bookId/*', pathname)?.params.bookId;

function getHistoryIndex(locationKey: string): number | null {
  if ((window.history.state?.key ?? 'default') !== locationKey) return null;
  const index: unknown = window.history.state?.idx;
  return typeof index === 'number' && Number.isSafeInteger(index) && index >= 0 ? index : null;
}

export function ColoringLibraryHistory({ children }: { children: ReactNode }) {
  const location = useLocation();
  const action = useNavigationType();
  const entries = useRef(new Map<string, Entry>());
  const previous = useRef<Entry | null>(null);

  useLayoutEffect(() => {
    const navigation = performance.getEntriesByType('navigation')[0] as
      PerformanceNavigationTiming | undefined;
    try {
      if (navigation?.type === 'reload' || navigation?.type === 'back_forward') {
        entries.current = new Map(JSON.parse(sessionStorage.getItem(storageKey) ?? '[]'));
      }
    } catch {
      // In-tab history still works when session storage is unavailable.
    }

    const saveEntries = () => {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify([...entries.current]));
      } catch {
        // Storage can be disabled or full.
      }
    };
    window.addEventListener('pagehide', saveEntries);
    return () => window.removeEventListener('pagehide', saveEntries);
  }, []);

  useLayoutEffect(() => {
    const index = getHistoryIndex(location.key);
    const from = previous.current;
    if (index === null) {
      previous.current = null;
      return;
    }

    let library: LibraryEntry | null = null;
    const known = entries.current.get(location.key);
    const bookId = getBookId(location.pathname);
    if (action === 'POP') {
      if (known?.index === index && known.path === getPath(location)) library = known.library;
    } else if (bookId && from) {
      if (
        action === 'PUSH' &&
        index === from.index + 1 &&
        from.pathname === '/dashboard' &&
        (location.state as { fromLibrary?: boolean } | null)?.fromLibrary === true
      ) {
        library = { index: from.index, key: from.key, path: from.path };
        entries.current.set(from.key, from);
      } else if (
        bookId === getBookId(from.pathname) &&
        index === from.index + (action === 'PUSH' ? 1 : 0)
      ) {
        library = from.library;
      }
    }

    // Full document navigations can reuse the router index. Track entries by
    // key so those visits cannot replace the recorded Library entry.
    let replacesLibrary = false;
    if (action === 'REPLACE' && from?.index === index) {
      const wasTracked = entries.current.delete(from.key);
      if (wasTracked && from.pathname === '/dashboard' && from.path === getPath(location)) {
        replacesLibrary = true;
        // Library can normalize its URL with a replace even when its filters
        // are unchanged. The same browser entry then has a new router key.
        for (const entry of entries.current.values()) {
          if (entry.library?.key === from.key) {
            entry.library = { ...entry.library, key: location.key };
          }
        }
      }
    }
    const entry = {
      index,
      key: location.key,
      pathname: location.pathname,
      path: getPath(location),
      library,
    };
    if (library || replacesLibrary) {
      entries.current.set(location.key, entry);
    }
    previous.current = entry;
  }, [action, location]);

  const getReturnOffset = useCallback((dashboardPath: string, currentKey: string) => {
    const index = getHistoryIndex(currentKey);
    if (index === null) return null;
    const current = entries.current.get(currentKey);
    const library = current?.library;
    if (
      current?.index !== index ||
      !library ||
      library.index >= index ||
      library.path !== dashboardPath
    )
      return null;

    // The source can have been replaced after a browser Back. Only jump to the
    // same entry we observed when opening the book.
    const source = entries.current.get(library.key);
    if (source?.index !== library.index || source.path !== library.path) return null;
    return library.index - index;
  }, []);

  return (
    <ColoringLibraryReturnContext.Provider value={getReturnOffset}>
      {children}
    </ColoringLibraryReturnContext.Provider>
  );
}
