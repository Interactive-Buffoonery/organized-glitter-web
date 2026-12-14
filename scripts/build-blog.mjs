import { spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { wordpressApiUrl } from '../blog/src/lib/wordpress.mjs';
import { optionalServiceUrl } from '../blog/src/lib/deployment.mjs';
import path from 'node:path';
import { loadEnv } from 'vite';

import { assembleBlog } from './assemble-blog.mjs';

const root = path.resolve(import.meta.dirname, '..');
const env = { ...loadEnv('production', root, ''), ...process.env };

if (env.BLOG_ENABLED === 'true') {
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
  const { posts } = JSON.parse(
    await readFile(path.join(root, 'blog/.generated/posts.json'), 'utf8')
  );
  const config = {
    api: env.WORDPRESS_API_URL ? wordpressApiUrl(env.WORDPRESS_API_URL).href : null,
    contact: optionalServiceUrl(env.WORDPRESS_CONTACT_URL),
    backend: optionalServiceUrl(env.VITE_POCKETBASE_URL),
    posts: posts.map(post => post.id),
    open: posts.filter(post => post.commentsOpen).map(post => post.id),
  };
  await writeFile(path.join(root, 'dist/blog-config.json'), JSON.stringify(config));
  await assembleBlog({
    appDist: path.join(root, 'dist'),
    blogDist: path.join(root, 'blog', 'dist'),
    siteUrl: env.VITE_APP_URL,
  });
}
