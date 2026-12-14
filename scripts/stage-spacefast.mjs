import { build } from 'vite';
import { STATIC_BLOG_PATHS } from '../blog/src/lib/wordpress.mjs';
import {
  cpSync,
  existsSync,
  globSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'dist');

if (!existsSync(resolve(output, 'app.html'))) {
  throw new Error('Build the app before staging Spacefast files');
}

mkdirSync(resolve(output, 'spacefast'), { recursive: true });
for (const file of ['handler.js', 'posthog.js']) {
  cpSync(resolve(root, 'spacefast', file), resolve(output, 'spacefast', file));
}
mkdirSync(resolve(output, 'server'), { recursive: true });
for (const file of ['app-route-policy.js', 'deployment-config.js', 'blog.js', 'google-photo.js']) {
  cpSync(resolve(root, 'server', file), resolve(output, 'server', file));
}
const featuresFile = resolve(output, 'features.json');
const googlePhotosEnabled =
  existsSync(featuresFile) && JSON.parse(readFileSync(featuresFile, 'utf8')).googlePhotos === true;
const blogConfig = resolve(output, 'blog-config.json');
const blog = existsSync(blogConfig) ? JSON.parse(readFileSync(blogConfig, 'utf8')) : {};
const liveModule = resolve(output, 'server/live-blog.js');
if (blog.api) {
  // Spacefast serves static files before Functions. Never publish stale aliases of live routes.
  const dynamic = ['sitemap.xml', 'updates/index.html', 'updates/rss.xml', 'updates/sitemap.xml'];
  for (const file of globSync(['updates/*/index.html', 'updates/page/*/index.html'], {
    cwd: output,
  })) {
    if (!STATIC_BLOG_PATHS.has(file.split('/')[1])) dynamic.push(file);
  }
  for (const file of dynamic) {
    const target = resolve(output, file);
    if (existsSync(target)) unlinkSync(target);
  }
  // Bundle the same sanitizer and feed generator as Astro for the Web API runtime.
  await build({
    configFile: false,
    publicDir: false,
    envFile: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      lib: {
        entry: resolve(root, 'server/live-blog.js'),
        formats: ['es'],
        fileName: () => 'live-blog.js',
      },
      outDir: resolve(output, 'server'),
      emptyOutDir: false,
      minify: true,
    },
  });
} else {
  writeFileSync(liveModule, 'export const createLiveBlog = () => null;\n');
}
const shell = readFileSync(resolve(output, 'app.html'), 'utf8');
const landing = readFileSync(resolve(output, 'index.html'), 'utf8');
const notFound = readFileSync(resolve(output, '404.html'), 'utf8');
const headerRules = readFileSync(resolve(output, '_headers'), 'utf8');
const securityHeaders = Object.fromEntries(
  headerRules
    .split('\n')
    .filter(line =>
      /^  (Content-Security-Policy|Permissions-Policy|X-Content-Type-Options|X-Frame-Options): /.test(
        line
      )
    )
    .map(line => {
      const separator = line.indexOf(':');
      return [line.slice(2, separator), line.slice(separator + 2)];
    })
);
for (const name of [
  'Content-Security-Policy',
  'Permissions-Policy',
  'X-Content-Type-Options',
  'X-Frame-Options',
]) {
  if (!securityHeaders[name]) throw new Error(`Missing ${name} in dist/_headers`);
}
writeFileSync(
  resolve(output, 'spacefast/app-pages.js'),
  `export const GOOGLE_PHOTOS_ENABLED = ${googlePhotosEnabled};\nexport const BLOG_CONFIG = ${JSON.stringify(blog)};\nexport const APP_SHELL_HTML = ${JSON.stringify(shell)};\nexport const LANDING_HTML = ${JSON.stringify(landing)};\nexport const NOT_FOUND_HTML = ${JSON.stringify(notFound)};\nexport const HTML_SECURITY_HEADERS = ${JSON.stringify(securityHeaders)};\n`
);
cpSync(resolve(root, 'spacefast/sf.jsonc'), resolve(output, 'sf.jsonc'));
