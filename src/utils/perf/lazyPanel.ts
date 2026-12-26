import { lazy, startTransition, type ComponentType } from 'react';

const fetchFile = (href: string) => {
  const link = document.createElement('link');
  return new Promise((resolve, reject) => {
    link.rel = 'modulepreload';
    link.crossOrigin = '';
    link.href = href;
    link.onload = resolve;
    link.onerror = reject;
    document.head.append(link);
  }).finally(() => link.remove());
};

async function fetchPanel(name: string) {
  // Let the menu appear first.
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));
  const config = document.getElementById('app-bootstrap-resources')?.textContent;
  if (!config) throw new Error('Panel files are only listed in production builds');
  const { entry, resources, graphs } = JSON.parse(config) as {
    entry: string;
    resources: string[];
    graphs: Record<string, string[]>;
  };
  const started = new Set([entry, ...resources]);
  const files = new Set(Object.keys(graphs).filter(file => file.startsWith(`/assets/${name}-`)));
  if (!files.size) throw new Error(`No files listed for ${name}`);
  // A Set visits entries added during iteration, so this walks the whole graph.
  for (const file of files)
    graphs[file]?.filter(dependency => !started.has(dependency)).forEach(f => files.add(f));
  await Promise.all([...files].map(fetchFile));
}

/**
 * `lazy()` with a `preload()` to call when the menu that leads to the panel opens, and an `open()`
 * to wrap the state update that shows it. A preloaded panel then appears without the placeholder,
 * which React otherwise keeps up for 300 ms. `name` is the panel's file name.
 *
 * A failed preload is silent and leaves the click to load the panel as usual. The files are
 * fetched before `load` runs because a failed import triggers the automatic page reload, and
 * Safari remembers a failed dependency until the next page load.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- same constraint as lazy()
export function lazyPanel<T extends ComponentType<any>>(
  name: string,
  load: () => Promise<{ default: T }>
) {
  let preloading = false;
  // React waits for a promise that has already resolved, but not for a repeated import().
  let ready: Promise<{ default: T }> | undefined;
  const preload = () => {
    if (preloading) return;
    preloading = true;
    fetchPanel(name)
      .then(load)
      .then(module => {
        ready = Promise.resolve(module);
      })
      .catch(() => {
        preloading = false;
      });
  };
  // A panel that is still loading skips the transition, which would delay its placeholder.
  const open = (update: () => void) => (ready ? startTransition(update) : update());
  return Object.assign(
    lazy(() => ready ?? load()),
    { preload, open }
  );
}
