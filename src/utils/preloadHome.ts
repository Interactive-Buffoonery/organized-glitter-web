let started = false;

/**
 * Downloads Home's files while someone signs in, without running them. Preload links rather than
 * import(), because a failed import() stays failed until the page reloads.
 */
export function preloadHome() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (started || connection?.saveData) return;
  started = true;

  const config = document.getElementById('app-bootstrap-resources')?.textContent;
  const { home = [] } = JSON.parse(config || '{}') as { home?: string[] };
  for (const href of home) {
    if (href.endsWith('.css')) {
      // A preload link logs a console warning when signing in takes more than a few seconds.
      fetch(href, { priority: 'low' })
        .then(response => response.blob())
        .catch(() => undefined);
      continue;
    }
    const link = document.createElement('link');
    link.rel = 'modulepreload';
    link.fetchPriority = 'low';
    link.href = href;
    document.head.append(link);
  }
}
