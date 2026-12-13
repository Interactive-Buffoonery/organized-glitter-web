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

  await page.goto('/profile');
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
    await select('Berry Cream');
    await expect(page.locator('html')).not.toHaveAttribute('data-palette');
  } finally {
    await select('Raspberry Sunrise');
  }
});
