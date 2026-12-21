import { spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { wordpressApiUrl } from '../blog/src/lib/wordpress.mjs';
import { optionalServiceUrl } from '../blog/src/lib/deployment.mjs';
import path from 'node:path';
import { loadEnv } from 'vite';

import { previewOverrides } from './e2e-targets.mjs';
import { assembleBlog } from './assemble-blog.mjs';

const root = path.resolve(import.meta.dirname, '..');
const env = { ...loadEnv('production', root, ''), ...process.env };

if (env.BLOG_ENABLED === 'true') {
  Object.assign(env, previewOverrides(env.VITE_APP_URL));
  const eventsParent = Number(env.WORDPRESS_EVENTS_PARENT_ID);
  if (
    env.WORDPRESS_EVENTS_PARENT_ID &&
    (!Number.isSafeInteger(eventsParent) || eventsParent <= 0 || !env.WORDPRESS_API_URL)
  ) {
    throw new Error('Events require a positive WordPress parent page ID and API URL');
  }
  const result = spawnSync('pnpm', ['--dir', 'blog', 'build'], {
    cwd: root,
    env: {
      ...env,
      BLOG_NAVIGATION_MANIFEST: path.join(root, 'dist', 'manifest.json'),
    },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  const { pages } = JSON.parse(
    await readFile(path.join(root, 'blog/.generated/posts.json'), 'utf8')
  );
  const config = {
    api: env.WORDPRESS_API_URL ? wordpressApiUrl(env.WORDPRESS_API_URL).href : null,
    contact: optionalServiceUrl(env.WORDPRESS_CONTACT_URL),
    backend: optionalServiceUrl(env.VITE_POCKETBASE_URL),
  };
  if (config.api) {
    config.site = new URL(env.VITE_APP_URL || 'http://localhost:3000').origin;
    config.appSitemap = await readFile(path.join(root, 'dist/sitemap.xml'), 'utf8');
    config.pages = pages
      .filter(page => page.slug !== 'subscription-confirmed')
      .map(page => page.url);
    if (eventsParent) {
      config.eventsParent = eventsParent;
      config.eventSuggestions = Boolean(config.contact && env.EVENT_SUGGESTIONS_ENABLED === 'true');
    }
    config.views = {};
    const blogRoot = path.join(root, 'blog/dist/updates');
    config.notFound = await readFile(path.join(blogRoot, '404.html'), 'utf8');
    for (const view of [
      'index',
      'archive',
      'open',
      'closed',
      ...(eventsParent ? ['events'] : []),
      ...(config.eventSuggestions ? ['event'] : []),
    ]) {
      config.views[view] = await readFile(
        path.join(blogRoot, 'runtime', view, 'index.html'),
        'utf8'
      );
    }
  }
  await writeFile(path.join(root, 'dist/blog-config.json'), JSON.stringify(config));
  await assembleBlog({
    appDist: path.join(root, 'dist'),
    blogDist: path.join(root, 'blog', 'dist'),
    siteUrl: env.VITE_APP_URL,
  });
}
