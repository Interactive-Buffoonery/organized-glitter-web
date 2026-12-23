import { useLocation, useNavigate } from 'react-router-dom';

const collectionPath = /^\/collections(?:\/[a-zA-Z0-9]+)?(?:\?[^#]*)?$/;
const libraryPath = /^\/dashboard(?:\?[^#]*)?$/;

export function useCollectionReturn(fallback: string, source: 'library' | 'collection' | 'notes') {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as { returnTo?: unknown; collectionHistory?: unknown } | null;
  const allowed =
    source === 'library'
      ? libraryPath
      : source === 'notes'
        ? /^\/notes(?:\?[^#]*)?$/
        : collectionPath;
  const path =
    typeof state?.returnTo === 'string' && allowed.test(state.returnTo) ? state.returnTo : null;
  return {
    path,
    back: () => {
      if (path && state?.collectionHistory === true) void navigate(-1);
      else void navigate(path ?? fallback);
    },
  };
}
