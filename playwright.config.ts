/**
 * Playwright config for local route-mount smoke tests.
 *
 * Scope: a fast pre-merge sanity run against the real browser for the class
 * of bug jsdom can't catch
 * (CSS-gated paths, real-browser event timing, service worker registration,
 * Radix primitives under real layout). See
 * `src/pages/__tests__/*-mount-smoke.test.tsx` for the jsdom companions.
 *
 * Invocation:
 *   pnpm exec playwright test           # run all tests headless
 *   pnpm exec playwright test --ui      # interactive debugger
 *   pnpm exec playwright test --headed  # see the browser window
 *
 * Shared runs use the dedicated Pangolin account. Managed and explicitly
 * local runs keep their isolated backend and credentials.
 */

import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { parseEnv } from 'node:util';
import { homedir } from 'node:os';
import { checkApp, devBackend, testBackend } from './scripts/e2e-targets.mjs';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const STORAGE_STATE = process.env.E2E_STORAGE_STATE
  ? path.resolve(rootDir, process.env.E2E_STORAGE_STATE)
  : path.join(rootDir, 'e2e', '.auth', 'user.json');
const hosted = process.env.SPACEFAST_QA_RUN === '1';
const appUrl = checkApp(process.env.E2E_APP_URL || 'http://localhost:3000', hosted);
const backend = testBackend(process.env.VITE_POCKETBASE_URL, !!process.env.E2E_QA_SUITE);
if (hosted && backend !== devBackend) throw new Error('Spacefast tests require Pangolin');
process.env.VITE_POCKETBASE_URL = backend;
const playwrightOutputDir = process.env.PLAYWRIGHT_OUTPUT_DIR || 'test-results';
const playwrightReportDir = process.env.PLAYWRIGHT_HTML_REPORT || 'playwright-report';

const readEnvFile = (filePath: string) =>
  fs.existsSync(filePath) ? parseEnv(fs.readFileSync(filePath, 'utf8')) : {};

const fileEnv =
  backend === devBackend
    ? readEnvFile(path.join(homedir(), '.config', 'organized-glitter', 'e2e-web.env'))
    : readEnvFile(path.join(rootDir, '.env.e2e.local'));

for (const [key, value] of Object.entries(fileEnv)) {
  if (
    /^E2E_(TEST_EMAIL|TEST_PASSWORD|FIXTURE_PROJECT_ID|COLORING_(BOOK|PAGE|MEDIUM)_ID|RANDOMIZER_PROJECT_IDS)$/.test(
      key
    ) &&
    process.env[key] === undefined
  ) {
    process.env[key] = value;
  }
}

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',

  // Fail the test suite if test.only is left in source.
  forbidOnly: !!process.env.CI,

  retries: process.env.CI ? 1 : 1,

  // Serialize locally so the login fixture can reuse the dev server cleanly.
  // CI would parallelize once we have isolated test backends.
  workers: 1,

  reporter: [['list'], ['html', { outputFolder: playwrightReportDir, open: 'never' }]],
  outputDir: playwrightOutputDir,

  use: {
    baseURL: appUrl,
    // Capture traces on the first retry; keep artifacts on failure only.
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      // Runs first. Logs in via the real /login form and writes a
      // storageState file that every other project reuses. See
      // e2e/fixtures/auth.setup.ts.
      name: 'setup',
      testMatch: /auth\.setup\.ts$/,
    },
    {
      // Public (unauthenticated) tests. Run in parallel with nothing that
      // depends on login state.
      name: 'public',
      testMatch: /[/\\]e2e[/\\](?:(?:pwa-safe-area)\.spec\.ts|a11y[/\\]public-a11y\.spec\.ts)$/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Authenticated route-mount sweep. Depends on the setup project so
      // storageState is ready before these tests run.
      name: 'authenticated',
      testMatch: /[/\\]e2e[/\\](?:authenticated[/\\].*|a11y[/\\]authenticated-a11y)\.spec\.ts$/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: STORAGE_STATE,
      },
    },
    ...(process.env.E2E_SCREEN_REVIEW === '1'
      ? [
          ['desktop', 'Desktop Chrome'],
          ['mobile-chrome', 'Pixel 5'],
          ['mobile-safari', 'iPhone 13'],
        ].map(([name, device]) => ({
          name: `screen-review-${name}`,
          testMatch: '**/screen-review/screen-review.spec.ts',
          dependencies: ['setup'],
          use: { ...devices[device], storageState: STORAGE_STATE },
        }))
      : []),
    ...(process.env.E2E_CAPTURE_EXAMPLES === '1'
      ? [
          {
            name: 'examples-desktop',
            testMatch: '**/screen-review/examples.spec.ts',
            dependencies: ['setup'],
            use: {
              ...devices['Desktop Chrome'],
              storageState: STORAGE_STATE,
              colorScheme: 'light' as const,
            },
          },
          {
            name: 'examples-mobile',
            testMatch: '**/screen-review/examples.spec.ts',
            dependencies: ['setup'],
            use: {
              ...devices['iPhone SE'],
              viewport: { width: 320, height: 568 },
              storageState: STORAGE_STATE,
              colorScheme: 'light' as const,
            },
          },
        ]
      : []),
  ],

  webServer:
    process.env.E2E_QA_SUITE === 'legacy'
      ? undefined
      : {
          command: 'node scripts/serve-e2e.mjs',
          url: `${appUrl}/login`,
          reuseExistingServer: false,
          timeout: 180_000,
          env: {
            NODE_ENV: 'production',
            VITE_APP_URL: appUrl,
            VITE_APP_VERSION: 'playwright-local',
            VITE_DEPLOYMENT_ENVIRONMENT: 'preview',
            VITE_PUBLIC_POSTHOG_KEY: '',
            VITE_PUBLIC_POSTHOG_HOST: '',
            BLOG_ENABLED: 'false',
            VITE_POCKETBASE_URL: backend,
            E2E_TEST_EMAIL: '',
            E2E_TEST_PASSWORD: '',
            APP_TEST_ENV: 'test',
          },
          cwd: rootDir,
        },
});
