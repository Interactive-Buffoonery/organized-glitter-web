import { defineConfig, loadEnv, type Plugin, type UserConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { searchForWorkspaceRoot } from 'vite';
import {
  collectionKeys,
  betaKeys,
  betaFeatureKeys,
  googlePhotosClientId,
  isBetaSite,
} from './src/lib/betaSite';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_ROUTE_PATHS, PUBLIC_PAGE_PATHS } from './server/app-route-policy.js';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { writeFileSync, readFileSync } from 'node:fs';
import { previewOverrides } from './scripts/e2e-targets.mjs';
import { serveGooglePhoto } from './server/google-photo-node.js';
import { buildContentSecurityPolicy, configuredOrigin } from './server/deployment-config.js';
import { injectAppIconLinks } from './scripts/app-icon-links.mjs';
import { ensureStartupScriptsBeforeAppModules } from './scripts/ensure-startup-script-order.mjs';
import { staticPages } from './scripts/static-pages.mjs';
import { bootstrapResources } from './scripts/bootstrap-build.mjs';
import { pwaModulePreloads } from './scripts/pwa-module-preloads.mjs';

/**
 * Inject the public PostHog key/host into public HTML entries so the
 * pre-React bootstrap shell can beacon bootstrap_failure_shown without the
 * React AnalyticsProvider. Uses the same public Vite env vars as the SDK.
 */
function injectPublicAnalyticsConfig(env: Record<string, string>, buildId: string): Plugin {
  return {
    name: 'og-inject-public-analytics-config',
    transformIndexHtml(html) {
      const key = env.VITE_PUBLIC_POSTHOG_KEY?.trim() || '';
      const host = env.VITE_PUBLIC_POSTHOG_HOST?.trim() || '';
      const enabledKey = host ? key : '';
      const snippet = `<script>window.__OG_PUBLIC_ANALYTICS__=${JSON.stringify({
        key: enabledKey,
        host,
        release: buildId,
        environment: env.VITE_DEPLOYMENT_ENVIRONMENT || 'production',
      })};</script>`;
      if (!html.includes('<!-- og-public-analytics -->')) {
        return html;
      }
      return html.replace('<!-- og-public-analytics -->', snippet);
    },
  };
}

/**
 * Vite injects bundled type=module scripts into <head>. Keep /js/loading.js
 * ahead of those tags so app-loaded listeners exist before React can mark ready.
 */
function preserveStartupScriptOrder(): Plugin {
  return {
    name: 'og-preserve-startup-script-order',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return ensureStartupScriptsBeforeAppModules(html);
      },
    },
  };
}

function deploymentOutput(env: Record<string, string>, betaSite: boolean): Plugin {
  const origin = configuredOrigin(env.VITE_APP_URL) || 'http://localhost:3000';
  const contact = env.VITE_CONTACT_EMAIL?.trim() || '';
  if (contact && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(contact)) {
    throw new Error('Invalid VITE_CONTACT_EMAIL');
  }
  return {
    name: 'og-deployment-output',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (betaSite) {
          html = html
            .replace('<title>', '<title>Beta: ')
            .replace(
              'name="apple-mobile-web-app-title" content="Organized Glitter"',
              'name="apple-mobile-web-app-title" content="OG Beta"'
            );
        }
        return (
          contact
            ? html
            : html.replace(
                /<a href="mailto:contact@example.invalid[^"]*">Email support<\/a>/g,
                '<span>Contact is not configured for this instance.</span>'
              )
        )
          .replaceAll('https://app.invalid', origin)
          .replaceAll('contact@example.invalid', contact);
      },
    },
    writeBundle(options) {
      const directory = options.dir || 'dist';
      writeFileSync(
        path.join(directory, 'features.json'),
        JSON.stringify({ googlePhotos: !!googlePhotosClientId(env) })
      );
      const headers = readFileSync(path.join(directory, '_headers'), 'utf8');
      writeFileSync(
        path.join(directory, '_headers'),
        headers.replace(
          /Content-Security-Policy: [^\n]+/,
          `Content-Security-Policy: ${buildContentSecurityPolicy(env, !!googlePhotosClientId(env))}`
        )
      );
      for (const name of ['robots.txt', 'sitemap.xml']) {
        const file = path.join(directory, name);
        writeFileSync(file, readFileSync(file, 'utf8').replaceAll('https://app.invalid', origin));
      }
    },
  };
}

async function loadBetaFeatures(token?: string) {
  if (!token) {
    console.warn('Beta features disabled. No public PostHog project key.');
    return [];
  }
  try {
    const response = await fetch('https://us.i.posthog.com/flags/?v=2', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: token,
        distinct_id: 'organized-glitter-web-beta-build',
        person_properties: { og_release_channel: 'beta' },
        flag_keys_to_evaluate: betaKeys,
      }),
    });
    if (!response.ok) throw new Error('Flag lookup failed');
    return betaFeatureKeys(await response.json());
  } catch {
    console.warn('Beta features disabled. PostHog flag lookup failed.');
    return [];
  }
}

export default defineConfig(async ({ mode, command }): Promise<UserConfig> => {
  const isProduction = mode === 'production';
  const projectRoot = fileURLToPath(new URL('.', import.meta.url));
  const worktreeParent = path.dirname(projectRoot);
  const dependencyRoot =
    path.basename(worktreeParent) === '.worktrees' ? path.dirname(worktreeParent) : projectRoot;
  const env = { ...loadEnv(mode, projectRoot, ''), ...process.env } as Record<string, string>;
  const branchBuild = isProduction ? previewOverrides(env.VITE_APP_URL) : undefined;
  Object.assign(env, branchBuild);
  const betaSite = isBetaSite(env.VITE_DEPLOYMENT_ENVIRONMENT, env.VITE_APP_URL);
  if (isProduction && !env.VITE_POCKETBASE_URL)
    throw new Error('VITE_POCKETBASE_URL is required for production builds');

  const privateApp = mode === 'capacitor' && env.VITE_APP_VERSION === 'capacitor-dev';
  const requested = (env.OG_CAPACITOR_KIT_FEATURES ?? '').split(',');
  const previewFeatures = (env.OG_BETA_FEATURES ?? '').split(',');
  const collectionsPreview =
    !!branchBuild && env.VITE_POCKETBASE_URL === 'https://ogdev.serabi.dev';
  const features = privateApp
    ? ['og-kit-details', 'og-kit-time', ...collectionKeys].filter(key => requested.includes(key))
    : collectionsPreview ||
        !isProduction ||
        /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/.test(env.VITE_APP_URL ?? '')
      ? collectionKeys.filter(key => previewFeatures.includes(key))
      : betaSite && command === 'build'
        ? await loadBetaFeatures(env.VITE_PUBLIC_POSTHOG_KEY)
        : [];
  if (betaSite && command === 'build') console.info('Enabled beta features', features);

  const resolvedBuildIdFromEnv =
    process.env.GITHUB_SHA || process.env.RAILWAY_GIT_COMMIT_SHA || process.env.VITE_APP_VERSION;

  const buildId = (() => {
    if (isProduction) {
      if (!resolvedBuildIdFromEnv) {
        throw new Error(
          'Missing build identifier for production build. Please set one of: GITHUB_SHA, RAILWAY_GIT_COMMIT_SHA, or VITE_APP_VERSION.'
        );
      }
      return resolvedBuildIdFromEnv;
    }

    return 'dev-build';
  })();

  return {
    base: '/', // Ensure all assets load from root path
    define: {
      ...(branchBuild && {
        'import.meta.env.VITE_POCKETBASE_URL': JSON.stringify(branchBuild.VITE_POCKETBASE_URL),
        'import.meta.env.VITE_DEPLOYMENT_ENVIRONMENT': JSON.stringify(
          branchBuild.VITE_DEPLOYMENT_ENVIRONMENT
        ),
      }),
      'import.meta.env.OG_BLOG_ENABLED': JSON.stringify(String(env.BLOG_ENABLED === 'true')),
      'import.meta.env.OG_BETA_FEATURES': JSON.stringify(features.join(',')),
      'import.meta.env.OG_COLLECTIONS_PREVIEW': JSON.stringify(String(collectionsPreview)),
      'import.meta.env.OG_BETA_SITE': JSON.stringify(String(betaSite)),
      __APP_BUILD_ID__: JSON.stringify(buildId),
      __APP_TEST_ENV__: JSON.stringify(process.env.APP_TEST_ENV || ''),
      // dist/index.html is the static landing; app routes fall back to the SPA shell.
      __SW_NAVIGATION_ALLOWLIST__: JSON.stringify(
        APP_ROUTE_PATHS.filter(route => route !== '/').map(
          route => `^${route.replace(/:[^/]+/g, '[^/?]+')}/?(?:\\?.*)?$`
        )
      ),
      // Public routes need their own initial HTML, including with an active service worker.
      __SW_NAVIGATION_DENYLIST__: JSON.stringify(
        PUBLIC_PAGE_PATHS.map(route => `^${route}/?(?:\\?.*)?$`).concat('^/updates(?:/|\\?|$)')
      ),
    },
    plugins: [
      {
        name: 'google-photo',
        configureServer(server) {
          if (googlePhotosClientId(env)) {
            server.middlewares.use('/api/google-photo', serveGooglePhoto);
          }
        },
      },
      staticPages(),
      {
        name: 'og-html-fragments',
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            return html.replace(/<!-- og-(theme|startup-error|social) -->/g, (_, name) =>
              readFileSync(new URL(`./src/html/${name}.html`, import.meta.url), 'utf8').trimEnd()
            );
          },
        },
      },
      deploymentOutput(env, betaSite),
      { name: 'og-app-icon-links', transformIndexHtml: injectAppIconLinks },
      injectPublicAnalyticsConfig(env, buildId),
      tailwindcss(),
      react(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        registerType: 'autoUpdate',
        devOptions: {
          enabled: true,
          type: 'module',
        },
        injectManifest: {
          // The post-build sourcemap step deletes all .map files (so none ship),
          // which would leave sw.js pointing at a now-404 sw.js.map. Disable the
          // service-worker sourcemap so no dangling reference is emitted.
          sourcemap: false,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}', 'images/chibi-wave.webp'],
          // The manifest uses images/logo.png and the site-* icons. Keep legacy URLs online.
          globIgnores: [
            // Load the landing page screenshot on demand like the other marketing photos.
            'images/marketing/randomizer-screenshot.png',
            'android-chrome-512x512.png',
            'apple-touch-icon.png',
            'favicon.ico',
            'favicon-16x16.png',
            'favicon-32x32.png',
          ],
        },
        includeAssets: ['site-icon.ico', 'site-touch-icon.png'],
        manifest: {
          name: betaSite ? 'Organized Glitter Beta' : 'Organized Glitter',
          short_name: betaSite ? 'OG Beta' : 'Organized Glitter',
          description:
            'A coloring book and diamond art tracker for stash status, progress photos, and completed projects',
          id: '/',
          // The manifest cannot follow the system or account appearance. Berry
          // Cream is the intentional branded install/splash fallback, even if
          // Dark replaces it after launch. Runtime chrome follows the selected
          // theme through theme-color.js.
          theme_color: '#f8e8f6',
          background_color: '#f8e8f6',
          display: 'standalone',
          scope: '/',
          start_url: '/login',
          icons: [
            {
              src: 'android-chrome-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'images/logo.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              // Adaptive icon so Android renders a proper masked shape instead of
              // a letterboxed square.
              src: 'android-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: 'site-touch-icon.png',
              sizes: '180x180',
              type: 'image/png',
            },
          ],
        },
      }),
      preserveStartupScriptOrder(),
      bootstrapResources(),
    ],

    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
      extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
      preserveSymlinks: false,
    },

    build: {
      // 'hidden' emits .map files (so PostHog can symbolicate minified stacks)
      // but omits the //# sourceMappingURL comment, so the maps are never
      // publicly linked from the shipped JS. They are uploaded to PostHog and
      // deleted post-build by scripts/upload-sourcemaps.mjs.
      sourcemap: isProduction ? 'hidden' : false,
      modulePreload: { resolveDependencies: pwaModulePreloads },
      manifest: 'manifest.json', // Enable manifest generation as manifest.json
      target: 'es2020',
      minify: 'terser',
      chunkSizeWarningLimit: 1000,
      terserOptions: {
        compress: {
          drop_console: mode === 'production',
          drop_debugger: true,
        },
        mangle: {
          safari10: true,
        },
        format: {
          comments: false,
        },
      },
      rollupOptions: {
        input: {
          main: fileURLToPath(new URL('./index.html', import.meta.url)),
          landing: fileURLToPath(new URL('./landing.html', import.meta.url)),
          about: fileURLToPath(new URL('./about.html', import.meta.url)),
          links: fileURLToPath(new URL('./links.html', import.meta.url)),
          privacy: fileURLToPath(new URL('./privacy.html', import.meta.url)),
          terms: fileURLToPath(new URL('./terms.html', import.meta.url)),
          ...(env.BLOG_ENABLED === 'true'
            ? {
                landingPost: fileURLToPath(new URL('./src/landing-post.ts', import.meta.url)),
                blogNavigation: fileURLToPath(
                  new URL('./src/blog-navigation.tsx', import.meta.url)
                ),
              }
            : {}),
        },
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;

            // Match exact package directory boundaries to avoid false matches
            // like `react-markdown` getting bucketed with `react`.
            const inPkg = (name: string) =>
              id.includes(`/node_modules/${name}/`) || id.includes(`\\node_modules\\${name}\\`);
            const inScope = (scope: string) =>
              id.includes(`/node_modules/${scope}/`) || id.includes(`\\node_modules\\${scope}\\`);

            // React + Radix + TanStack Query share a tight dependency graph
            // (Radix uses React internals, Query uses React, several packages
            // re-export React utilities). Keeping them in separate chunks
            // creates circular vendor chunks that Rollup warns about and that
            // can cause runtime init-order issues. Bundling them together is
            // simpler, cacheable across deploys, and still cleanly separated
            // from app code.
            if (
              inPkg('react') ||
              inPkg('react-dom') ||
              inPkg('react-is') ||
              inPkg('scheduler') ||
              inPkg('react-router') ||
              inPkg('react-router-dom') ||
              inPkg('@remix-run/router') ||
              inScope('@radix-ui') ||
              inScope('@tanstack')
            ) {
              return 'react-vendor';
            }
            if (inPkg('pocketbase')) {
              return 'pocketbase-vendor';
            }
            if (inPkg('posthog-js') || inScope('@posthog')) {
              return 'analytics-vendor';
            }
            if (inPkg('react-hook-form') || inScope('@hookform') || inPkg('zod')) {
              return 'form-vendor';
            }
            if (
              inPkg('lucide-react') ||
              inPkg('sonner') ||
              inPkg('vaul') ||
              inPkg('next-themes') ||
              inPkg('class-variance-authority') ||
              inPkg('clsx') ||
              inPkg('tailwind-merge') ||
              inPkg('tw-animate-css')
            ) {
              return 'ui-vendor';
            }

            return undefined;
          },
        },
      },
    },

    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-router-dom',
        '@tanstack/react-query',
        'workbox-window',
      ],
      exclude: ['pocketbase'],
    },

    server: {
      port: 3000,
      host: true,
      strictPort: false, // Allow fallback to next available port
      fs: {
        allow: Array.from(new Set([searchForWorkspaceRoot(projectRoot), dependencyRoot])),
      },
      hmr: {
        port: undefined, // Use same port as dev server
      },
      cors: true,
    },

    preview: {
      port: 3001,
      host: true,
    },
  };
});
