import { expect, test } from '@playwright/test';
import { isLocalUrl } from '../fixtures/local-safety';
import { waitForScreenshotReady } from './assertions';
import { captureScreenReviewScreenshot } from './screenshot';

test('capture the example library and Stats', async ({ page, baseURL }, testInfo) => {
  if (!isLocalUrl(baseURL) || !isLocalUrl(process.env.VITE_POCKETBASE_URL)) {
    throw new Error('Example screenshots require a local app and PocketBase.');
  }

  const capture = async (screenTitle: string) => {
    await waitForScreenshotReady(page, screenTitle);
    await captureScreenReviewScreenshot({
      page,
      path: testInfo.outputPath(`${screenTitle.toLowerCase()}.png`),
      projectName: testInfo.project.name,
      screenTitle,
    });
  };

  await page.goto('/dashboard');
  await expect(page.getByText('Summer Garden Blooms', { exact: true }).first()).toBeVisible();
  await capture('Library');

  await page.goto('/stats');
  await expect(page.getByRole('heading', { name: 'Stats', exact: true })).toBeVisible();
  await expect(page.getByLabel(/Completions by (month|year)/).first()).toBeVisible();
  await capture('Stats');
});
