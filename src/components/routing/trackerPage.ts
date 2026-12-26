import { lazy, type ComponentType } from 'react';

type PageModule = { default: ComponentType };

/**
 * `lazy()` with a `preload()`, for pages that wait on a tracker check first. React keeps a
 * placeholder up for 300 ms once it shows one, so a page that is already loaded must skip it.
 */
export function trackerPage(load: () => Promise<PageModule>) {
  let loading: Promise<PageModule> | undefined;
  let loaded: PageModule | undefined;
  const start = () =>
    (loading ??= load().then(
      module => (loaded = module),
      error => {
        // Let the page ask again.
        loading = undefined;
        throw error;
      }
    ));
  // lazy() accepts any thenable. This one answers at once, where a finished promise would still
  // make React show the placeholder.
  const ready = { then: (resolve: (module: PageModule) => void) => resolve(loaded!) };

  return Object.assign(
    lazy(() => (loaded ? (ready as Promise<PageModule>) : start())),
    // The page's own render reports a failed load.
    { preload: () => void start().catch(() => {}) }
  );
}
