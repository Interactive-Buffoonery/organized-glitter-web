import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { runnerImport } from 'vite';
import { createLocalBuildRequestHandler } from '../server/local-build-server.js';

const STYLESHEET = /<link rel="stylesheet" crossorigin href="\/assets\/[^"]+\.css">/g;
const STYLESHEET_MARKER = '<!-- og-app-stylesheet -->';
const PAGE_MARKER = '<!-- og-static-page -->';
const AUTH_ACTIONS_MARKER = '<!-- og-static-auth-actions -->';
const initialAppearance = readFileSync(new URL('./initial-appearance.js', import.meta.url), 'utf8');

/**
 * Serve the prerendered landing as dist/index.html and move the SPA shell to
 * dist/app.html. Static pages reuse the app's hashed stylesheet so they share
 * one cached file. The critical layer comes first and has the lowest cascade
 * priority, so it only shapes a page when that stylesheet fails to load.
 */
export function promoteStaticPages(bundle, emitFile, criticalCss) {
  const app = bundle['index.html'].source;
  const stylesheets = app.match(STYLESHEET);
  if (!stylesheets) throw new Error('Static pages need the app stylesheet');
  const styles = [`<style>\n${criticalCss}\n</style>`, ...stylesheets].join('\n    ');
  for (const asset of Object.values(bundle)) {
    if (asset.type === 'asset' && String(asset.source).includes(STYLESHEET_MARKER)) {
      asset.source = String(asset.source).replace(STYLESHEET_MARKER, styles);
    }
  }
  let landing = bundle['landing.html'].source;
  const preview = Object.values(bundle).find(
    file => file.type === 'chunk' && file.isEntry && file.name === 'landingPost'
  );
  if (preview) {
    landing = landing.replace(
      '</body>',
      `<script type="module" src="/${preview.fileName}"></script></body>`
    );
  }
  delete bundle['index.html'];
  delete bundle['landing.html'];
  emitFile({ type: 'asset', fileName: 'app.html', source: app });
  emitFile({ type: 'asset', fileName: 'index.html', source: landing });
}

/** Static pages only render at build time; pnpm dev serves the SPA for them. */
function serveSpaInDev() {
  return {
    name: 'og-static-pages-dev',
    apply: 'serve',
    configurePreviewServer(server) {
      server.middlewares.use(
        createLocalBuildRequestHandler({
          staticDir: path.resolve(server.config.root, server.config.build.outDir),
        })
      );
    },
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const pathname = req.url?.split('?')[0].replace(/\/$/, '') ?? '';
        const file = path.join(server.config.root, `${pathname}.html`);
        if (
          /^\/[a-z-]+$/.test(pathname) &&
          existsSync(file) &&
          readFileSync(file, 'utf8').includes(PAGE_MARKER)
        ) {
          req.url = '/index.html';
        }
        next();
      });
    },
  };
}

/** @returns {import('vite').Plugin[]} */
export function staticPages() {
  let config;
  const build = {
    name: 'og-static-pages',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html, { filename }) {
        if (!html.includes(PAGE_MARKER)) {
          return html.replace('</head>', `<script>${initialAppearance}</script></head>`);
        }
        html = html.replace(
          AUTH_ACTIONS_MARKER,
          `<script data-static-auth>${initialAppearance}</script>`
        );
        const { module } = await runnerImport('/src/components/marketing/StaticPages.tsx', {
          configFile: false,
          root: config.root,
          mode: config.mode,
          define: config.define,
          resolve: { alias: { '@': path.join(config.root, 'src') } },
          esbuild: { jsx: 'automatic' },
          logLevel: 'error',
        });
        return html.replace(PAGE_MARKER, module.renderStaticPage(path.basename(filename, '.html')));
      },
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const criticalCss = readFileSync(
          path.join(config.root, 'src/styles/static-critical.css'),
          'utf8'
        ).trim();
        promoteStaticPages(bundle, file => this.emitFile(file), criticalCss);
      },
    },
  };
  return [build, serveSpaInDev()];
}
