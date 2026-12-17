import { expect, test } from '@playwright/test';

for (const width of [1440, 390]) {
  for (const theme of ['light', 'dark']) {
    test(`library cards and filters at ${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.emulateMedia({ colorScheme: theme as 'light' | 'dark' });
      await page.addInitScript(theme => localStorage.setItem('theme', theme), theme);
      for (const craft of ['diamond', 'coloring']) {
        const route = craft === 'diamond' ? '/dashboard' : '/coloring';
        await page.goto(width < 640 ? route + '?includeArchived=true' : route);
        await expect(page.getByTestId('library-page-heading')).toBeVisible();
        await expect(
          page.getByRole('button', { name: 'Diamond paintings', exact: true })
        ).toBeVisible();
        await expect(
          page.getByRole('button', { name: 'Coloring books', exact: true })
        ).toBeVisible();
        const chips = page.getByRole('group', { name: 'Filter by status' });
        if (width >= 1024) {
          await expect(chips.getByRole('button', { name: /^All \d+/ })).toBeVisible();
          await expect(
            chips.getByRole('button', { name: / 0$/ }).filter({ hasNotText: 'All' })
          ).toHaveCount(0);
        }
        const createAction = page.getByRole('link', {
          name: craft === 'diamond' ? 'New kit' : 'New book',
          exact: true,
        });
        if (width < 640) await expect(createAction).toBeHidden();
        else await expect(createAction).toBeVisible();
        if (width < 640) {
          await page.getByRole('button', { name: 'Filters (1)' }).click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await page
            .getByRole('dialog')
            .getByRole('button', { name: 'Close filters', exact: true })
            .last()
            .click();
          await expect(page.getByRole('dialog')).toBeHidden();
        }
        if (width < 1024) {
          const view = page.getByRole('button', { name: /^Sort & view/ });
          await view.click();
          const columns = (count: number) => page.getByRole('button', { name: count + ' across' });
          await expect(columns(2)).toHaveAttribute('aria-pressed', 'true');
          if (craft === 'diamond') {
            for (const size of [360, 359, 320]) {
              await page.setViewportSize({ width: size, height: 1000 });
              await expect(columns(2)).toHaveAttribute('aria-pressed', 'true');
            }
          }
          const sortBy = page.getByRole('combobox', { name: 'Sort by' });
          await sortBy.click();
          const field = craft === 'diamond' ? 'Kit name' : 'Title';
          await page.getByRole('option', { name: field, exact: true }).click();
          const reverse = page.getByRole('button', { name: 'Z → A' });
          await reverse.click();
          await columns(4).click();
          await page.getByRole('button', { name: 'Done', exact: true }).click();
          await expect(page.getByRole('button', { name: 'Filters (1)' })).toBeVisible();
          await page.reload();
          await view.click();
          await expect(sortBy).toHaveText(field);
          await expect(reverse).toHaveAttribute('aria-pressed', 'true');
          await expect(columns(4)).toHaveAttribute('aria-pressed', 'true');
          await page.setViewportSize({ width, height: 1000 });
          await columns(craft === 'diamond' ? 3 : 2).click();
          await page.getByRole('button', { name: 'Done', exact: true }).click();
          const status = page.getByRole(craft === 'diamond' ? 'combobox' : 'button', {
            name: /^Status:/,
          });
          const rowRole = craft === 'diamond' ? 'option' : 'menuitemcheckbox';
          await expect(status).toHaveText(
            craft === 'diamond' ? /^Status: All projects \(\d+\)$/ : /^Status: All books \(\d+\)$/
          );
          await status.click();
          await page.getByRole(rowRole, { name: /^In progress \d+$/ }).click();
          await expect(page).toHaveURL(/status=/);
          await expect(status).toHaveText(/^Status: In progress \(\d+\)$/);
          await status.click();
          await page.getByRole(rowRole, { name: /^All \d+$/ }).click();
        } else {
          const chip = chips.getByRole('button', { name: /^In progress \d+$/ });
          await chip.click();
          await expect(chip).toHaveAttribute('aria-pressed', 'true');
          await expect(page).toHaveURL(/status=/);
          await chips.getByRole('button', { name: /^All/ }).click();
        }
        await expect(
          page.getByRole('heading', {
            name: craft === 'diamond' ? 'Local Active Kit' : 'Local Garden Coloring Book',
            exact: true,
          })
        ).toBeVisible();
        const screenshotDir = process.env.E2E_LIBRARY_SCREENSHOTS;
        if (screenshotDir)
          await page.screenshot({
            path: `${screenshotDir}/${craft}-${width}-${theme}.png`,
            fullPage: true,
            animations: 'disabled',
          });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
        ).toBe(true);
      }
    });
  }
}

test('landscape phones can reach both ends of Sort by', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [route, first, last] of [
    ['/dashboard', 'Last updated', 'Width'],
    ['/coloring', 'Date added', 'Last activity'],
  ] as const) {
    await page.goto(route);
    await page.getByRole('button', { name: /^Sort & view/ }).click();
    for (const view of ['Grid', 'List']) {
      await page.getByRole('button', { name: view, exact: true }).click();
      const sort = page.getByRole('combobox', { name: 'Sort by' });
      for (const name of [last, first]) {
        await sort.click();
        const option = page.getByRole('option', { name, exact: true });
        await option.scrollIntoViewIfNeeded();
        await expect
          .soft(option, route + ' ' + view + ' ' + name)
          .toBeInViewport({ ratio: 0.95, timeout: 1500 });
        await page.keyboard.press('Escape');
      }
    }
  }
});
