import { expect, test } from '@playwright/test';
import { isLocalUrl } from '../fixtures/local-safety';
import { waitForScreenshotReady } from './assertions';

test('capture the example library and Stats', async ({ page, baseURL }, testInfo) => {
  if (!isLocalUrl(baseURL) || !isLocalUrl(process.env.VITE_POCKETBASE_URL)) {
    throw new Error('Example screenshots require a local app and PocketBase.');
  }

  await page.goto('/dashboard');
  await expect(page.getByText('Summer Garden Blooms', { exact: true }).first()).toBeVisible();
  await waitForScreenshotReady(page, 'Library');
  await page.screenshot({ path: testInfo.outputPath('library.png'), fullPage: true });

  await page.goto('/stats');
  await expect(page.getByRole('heading', { name: 'Stats', exact: true })).toBeVisible();
  await expect(page.getByLabel(/Completions by (month|year)/).first()).toBeVisible();
  await waitForScreenshotReady(page, 'Stats');
  await page.screenshot({ path: testInfo.outputPath('stats.png'), fullPage: true });
});
