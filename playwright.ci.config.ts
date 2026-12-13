import { defineConfig, devices, type Project } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const storageState = process.env.E2E_STORAGE_STATE
  ? path.resolve(rootDir, process.env.E2E_STORAGE_STATE)
  : path.join(rootDir, 'e2e', '.auth', 'ci-user.json');
const appUrl = process.env.E2E_APP_URL || 'http://127.0.0.1:3000';
const legacyFull = process.env.E2E_QA_SUITE === 'full';
const projectSuffix = legacyFull ? 'full' : 'smoke';
if (!process.env.E2E_STORAGE_STATE) process.env.E2E_STORAGE_STATE = storageState;

const publicInventory = /[/\\]e2e[/\\]a11y[/\\]public-a11y\.spec\.ts$/;
const publicWebkitInventory = /[/\\]e2e[/\\]pwa-safe-area\.spec\.ts$/;
export const chromiumSmokeInventory = [
  /[/\\]e2e[/\\]authenticated[/\\](?:appearance-local|archive-v3-restore-local|dashboard-reset-and-links-local|import-export-local|project-create-cover-local|project-delete-atomic-local|project-field-clearing|session-expiry-local)\.spec\.ts$/,
  /[/\\]e2e[/\\]ci[/\\]coloring-book-create-flow\.spec\.ts$/,
  /[/\\]e2e[/\\]a11y[/\\]authenticated-a11y\.spec\.ts$/,
];
export const webkitFlowInventory = [
  /[/\\]e2e[/\\]ci[/\\](?:mobile-webkit-smoke|coloring-book-create-flow)\.spec\.ts$/,
  /[/\\]e2e[/\\]authenticated[/\\]dashboard-reset-and-links-local\.spec\.ts$/,
];

const mobileWebkitFlows =
  /opens Library at the top|returns from nested coloring pages|keeps a pending company edit|opens the compact row actions|restores scroll after account menu|opens the bottom add menu|keeps primary touch targets|opens coloring filters accessibly|shows whole diamond status rows|creates a book and edits|explains a disabled coloring tracker at \/projects\/new/i;

const deletionInventory = /[/\\]e2e[/\\]authenticated[/\\]account-deletion-local\.spec\.ts$/;

const setupProject: Project = {
  name: 'setup',
  testMatch: /auth\.setup\.ts$/,
  use: { ...devices['Desktop Chrome'] },
};

const projects: Project[] = [
  setupProject,
  {
    name: `public-chromium-${projectSuffix}`,
    testMatch: publicInventory,
    use: { ...devices['Desktop Chrome'] },
  },
  {
    name: `public-webkit-${projectSuffix}`,
    testMatch: publicWebkitInventory,
    use: { ...devices['iPhone 13'] },
  },
  {
    name: `authenticated-chromium-${projectSuffix}`,
    testMatch: chromiumSmokeInventory,
    dependencies: ['setup'],
    use: { ...devices['Desktop Chrome'], storageState },
  },
  {
    name: `disposable-chromium-${projectSuffix}`,
    testMatch: [
      deletionInventory,
      /[/\\]e2e[/\\]authenticated[/\\]tag-tracker-access-local\.spec\.ts$/,
    ],
    use: { ...devices['Desktop Chrome'] },
  },
  {
    name: `disposable-webkit-${projectSuffix}`,
    testMatch: deletionInventory,
    grep: /reverifies the same proof/i,
    use: { ...devices['iPhone 13'] },
  },
  {
    name: legacyFull ? 'authenticated-webkit-full' : 'mobile-webkit-smoke',
    testMatch: webkitFlowInventory,
    grep: mobileWebkitFlows,
    dependencies: ['setup'],
    use: { ...devices['iPhone 13'], storageState },
  },
];

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  testIgnore: '**/screen-review/**',
  forbidOnly: true,
  retries: 0,
  workers: 1,
  preserveOutput: 'never',
  reporter: [
    ['list'],
    [
      './scripts/playwright-safe-qa-reporter.mjs',
      { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE },
    ],
  ],
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR || 'test-results',
  use: {
    baseURL: appUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects,
});
