import { expect, test } from '@playwright/test';
import { assertLocalE2ETargets } from '../fixtures/local-safety';

test('new accounts start in Raspberry Sunrise and can switch to Berry Cream', async ({
  page,
  baseURL,
}) => {
  assertLocalE2ETargets({
    appUrl: baseURL,
    pocketBaseUrl: process.env.VITE_POCKETBASE_URL,
    specName: 'appearance',
  });

  const screenshots = process.env.E2E_LIBRARY_SCREENSHOTS;
  const openSettings = async (width: number, theme: string) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/overview');
    // Loading screens have their own header, so a menu opened too early closes.
    await expect(page.getByRole('heading', { name: /^Welcome back,/ })).toBeVisible();
    await page
      .getByRole('button', { name: width === 320 ? 'Open account menu' : 'Toggle theme' })
      .click();
    const current = page.getByText(`Current theme: ${theme}`, { exact: true });
    await expect(current).toBeVisible();
    const link = page.getByText('Choose a theme in Settings', { exact: true });
    if (screenshots) {
      await link.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${screenshots}/theme-${width}.png`, animations: 'disabled' });
    }
    await link.click();
    await expect(page.getByRole('group', { name: 'Color palette' })).toBeInViewport();
  };

  await openSettings(1280, 'Raspberry Sunrise');
  const original = page.getByRole('radio', { name: 'Raspberry Sunrise' });
  await expect(original).toBeChecked();
  const select = async (name: string) => {
    const choice = page.getByRole('radio', { name });
    await choice.check();
    await expect(page.getByRole('group', { name: 'Color palette' })).toHaveAttribute(
      'aria-busy',
      'false'
    );
    await page.reload();
    await expect(choice).toBeChecked();
  };

  try {
    await select('Pool Party');
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'pool-party');
    await openSettings(320, 'Pool Party');
    await select('Berry Cream');
    await expect(page.locator('html')).not.toHaveAttribute('data-palette');
  } finally {
    await page.goto('/profile');
    await select('Raspberry Sunrise');
  }
});
