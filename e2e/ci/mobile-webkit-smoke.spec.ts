import { expect, test } from '@playwright/test';

import { expectNoStructuralAxeViolations, pressEscape } from '../a11y/axe-test';

test.describe('mobile WebKit critical interactions', () => {
  // A service worker would answer the status request before page.route sees it.
  test.use({ serviceWorkers: 'block' });

  test('restores scroll after account menu dismissal and navigation', async ({ page }) => {
    await page.goto('/projects/localproject003');
    await expect(page.getByRole('button', { name: 'Edit project' })).toBeVisible();
    const scrollY = () => page.evaluate(() => window.scrollY);
    await page.evaluate(() => window.scrollTo({ top: 460, behavior: 'instant' }));
    await expect.poll(scrollY).toBe(460);
    const menu = page.getByRole('button', { name: 'Open account menu' });
    for (const navigate of [false, true]) {
      await menu.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      if (navigate) await page.getByRole('link', { name: 'Stats', exact: true }).click();
      else await page.getByRole('button', { name: 'Close account menu' }).click();
      await expect(page.getByRole('dialog')).toBeHidden();
      if (!navigate) await expect.poll(scrollY).toBe(460);
    }
    await expect(page.getByRole('heading', { name: 'Stats', exact: true })).toBeVisible();
    await expect.poll(scrollY).toBe(0);
    await page.goBack();
    await expect.poll(scrollY).toBe(460);
  });

  test('opens the bottom add menu accessibly', async ({ page }) => {
    await page.goto('/overview');
    await expect(page.getByRole('heading', { name: /^Welcome back,/ })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole('button', { name: 'Add new item' }).click();
    await expect(page.getByRole('menuitem', { name: /new/i }).first()).toBeVisible();
    await expectNoStructuralAxeViolations(page, { include: '[role="menu"]' });
    await pressEscape(page);
    await expectNoStructuralAxeViolations(page);
  });

  test('opens coloring filters accessibly', async ({ page }) => {
    await page.goto('/dashboard?craft=coloring');
    await expect(page.getByRole('searchbox', { name: 'Search coloring books' })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole('button', { name: /open filters|filters/i }).click();
    await expect(page.locator('h2:not(.sr-only)', { hasText: 'Filters' })).toBeVisible();
    await expectNoStructuralAxeViolations(page);
    await expect(
      page.getByRole('checkbox', { name: 'Mystery books only', exact: true })
    ).toBeVisible();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Close filters', exact: true })
      .last()
      .click();
    const status = page.getByRole('button', { name: /^Status: All \d+$/ });
    await status.click();
    const menu = page.getByRole('menu', { name: /^Status:/ });
    await expect(
      menu.getByRole('menuitemcheckbox', { name: /^All \d+$/, checked: true })
    ).toBeVisible();
    await pressEscape(page);
    await expect(status).toBeFocused();
    await status.click();
    await menu.getByRole('menuitemcheckbox', { name: /^In progress \d+$/ }).click();
    await expect(page.getByRole('button', { name: /^Status: In progress \d+$/ })).toBeVisible();
    await expect(page).toHaveURL(/status=in_progress/);
    await page.getByRole('button', { name: 'Open filters', exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'Filters' });
    await panel.getByRole('checkbox', { name: 'Mystery books only' }).check();
    await panel.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(panel.getByRole('checkbox', { name: 'Mystery books only' })).not.toBeChecked();
    await expect(page).toHaveURL(/status=in_progress/);
    await expectNoStructuralAxeViolations(page);
  });

  test('shows whole diamond status rows on short screens', async ({ page }) => {
    // The shared QA library has too few statuses to fill the status list.
    const statuses = ['wishlist', 'purchased', 'stash', 'kitted', 'progress', 'completed'];
    await page.route(
      url =>
        /\/projects\/records$/.test(url.pathname) && url.searchParams.get('fields') === 'status',
      route =>
        route.fulfill({
          headers: { 'access-control-allow-origin': '*' },
          json: { items: statuses.map(status => ({ status })) },
        })
    );

    await page.goto('/dashboard?craft=diamond');
    const diamondStatus = page.getByRole('combobox', { name: /^Status:/ });
    await expect(diamondStatus).toHaveAccessibleName(/^Status: All \d+$/);
    // The status list opens upward on short screens and must never cut a row in half.
    const options = page.getByRole('option');
    const visibleRows = async () => {
      const list = page.getByRole('listbox').getByRole('presentation').first();
      const bounds = (await list.boundingBox())!;
      const listPadding = 4;
      const rows = await Promise.all((await options.all()).map(row => row.boundingBox()));
      return rows.map(row => {
        const top = Math.max(row!.y, bounds.y + listPadding);
        const bottom = Math.min(row!.y + row!.height, bounds.y + bounds.height - listPadding);
        return Number(Math.max(0, (bottom - top) / row!.height).toFixed(1));
      });
    };
    const openWithRoomAbove = async (room: number) => {
      await diamondStatus.evaluate((control, room) => {
        document.body.style.paddingBlock = '600px';
        window.scrollBy({ top: control.getBoundingClientRect().top - room, behavior: 'instant' });
      }, room);
      await diamondStatus.click();
      await expect(page.getByRole('listbox')).toHaveAttribute('data-side', 'top');
    };
    const rowCount = statuses.length + 1;
    await page.setViewportSize({ width: 320, height: rowCount * 44 + 180 });
    await expect(page.getByRole('button', { name: 'Open account menu' })).toBeInViewport({
      ratio: 1,
    });

    const roomForEveryRow = rowCount * 44 + 16;
    await openWithRoomAbove(roomForEveryRow);
    await expect.poll(visibleRows).toEqual(Array(rowCount).fill(1));
    await pressEscape(page);

    await openWithRoomAbove(roomForEveryRow - 30);
    const wholeRows = Array<number>(rowCount - 2).fill(1);
    await expect.poll(visibleRows).toEqual([...wholeRows, 0, 0]);
    await page.keyboard.press('End');
    await expect.poll(visibleRows).toEqual([0, 0, ...wholeRows]);
    await pressEscape(page);

    await diamondStatus.click();
    await page.getByRole('option', { name: /^In progress \d+$/ }).click();
    await expect(diamondStatus).toHaveAccessibleName(/^Status: In progress \d+$/);
    await expect(page).toHaveURL(/status=progress/);
    await expectNoStructuralAxeViolations(page);
  });
});
