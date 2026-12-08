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
  const entries = useRef(new Map<number, Entry>());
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
    const known = entries.current.get(index);
    const bookId = getBookId(location.pathname);
    if (action === 'POP') {
      if (known?.key === location.key) library = known.library;
    } else if (bookId && from) {
      if (
        action === 'PUSH' &&
        index === from.index + 1 &&
        from.pathname === '/dashboard' &&
        (location.state as { fromLibrary?: boolean } | null)?.fromLibrary === true
      ) {
        library = { index: from.index, key: from.key, path: from.path };
      } else if (bookId === getBookId(from.pathname)) {
        library = from.library;
      }
    }

    if (action === 'PUSH') {
      for (const knownIndex of entries.current.keys()) {
        if (knownIndex >= index) entries.current.delete(knownIndex);
      }
    }
    const entry = {
      index,
      key: location.key,
      pathname: location.pathname,
      path: getPath(location),
      library,
    };
    entries.current.set(index, entry);
    previous.current = entry;
  }, [action, location]);

  const getReturnOffset = useCallback((dashboardPath: string, currentKey: string) => {
    const index = getHistoryIndex(currentKey);
    if (index === null) return null;
    const current = entries.current.get(index);
    const library = current?.library;
    if (
      current?.key !== currentKey ||
      !library ||
      library.index >= index ||
      library.path !== dashboardPath
    )
      return null;

    // The source can have been replaced after a browser Back. Only jump to the
    // same entry we observed when opening the book.
    if (entries.current.get(library.index)?.key !== library.key) return null;
    return library.index - index;
  }, []);

  return (
    <ColoringLibraryReturnContext.Provider value={getReturnOffset}>
      {children}
    </ColoringLibraryReturnContext.Provider>
  );
}
