import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'overview-layout.spec.ts',
  forbidOnly: true,
  use: { baseURL: 'http://localhost:3197' },
  webServer: {
    command: 'pnpm exec vite --port 3197 --strictPort',
    url: 'http://localhost:3197/e2e/fixtures/overview-layout/index.html',
    reuseExistingServer: false,
    env: {
      VITE_POCKETBASE_URL: 'http://127.0.0.1:8090',
      VITE_APP_VERSION: 'overview-layout-test',
      APP_TEST_ENV: 'test',
    },
  },
});
