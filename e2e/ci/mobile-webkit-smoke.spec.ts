import { expect, test, type Locator } from '@playwright/test';

import { expectNoStructuralAxeViolations, pressEscape } from '../a11y/axe-test';

test.describe('mobile WebKit critical interactions', () => {
  // A service worker would answer the status request before page.route sees it.
  test.use({ serviceWorkers: 'block' });

  test('restores scroll after account menu dismissal and navigation', async ({ page }) => {
    await page.goto(`/projects/${process.env.E2E_FIXTURE_PROJECT_ID ?? 'localproject003'}`);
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

  test('keeps the kit cover on screen beside many previous covers', async ({ page }) => {
    const covers = 20;
    await page.route(/\/collections\/projects\/records\/[^/?]+(\?|$)/, async route => {
      const response = await route.fetch();
      const album = Array.from({ length: covers }, (_, index) => `previous-${index}.jpg`);
      await route.fulfill({ response, json: { ...(await response.json()), album } });
    });
    await page.goto(`/projects/${process.env.E2E_FIXTURE_PROJECT_ID ?? 'localproject003'}`);

    // These arrows sit on the left and right edges of the cover.
    for (const name of ['Previous photo', 'Next photo']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
    }
    const last = page.getByRole('button', { name: `Show previous cover ${covers}`, exact: true });
    await last.tap();
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(last).toHaveAttribute('aria-current', 'true');
  });

  test('opens the Home add menu accessibly', async ({ page }) => {
    await page.goto('/overview');
    await expect(page.getByRole('heading', { name: /^Welcome back,/ })).toBeVisible({
      timeout: 15_000,
    });

    const more = page.getByRole('button', { name: /^More actions for / }).first();
    await more.click();
    await page.getByRole('menuitem', { name: 'Log progress' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await pressEscape(page);
    await expect(more).toBeFocused();
    await page.getByRole('button', { name: 'Add new item' }).click();
    await expect(page.getByRole('menuitem', { name: /new/i }).first()).toBeVisible();
    await expectNoStructuralAxeViolations(page, { include: '[role="menu"]' });
    await pressEscape(page);
    await expectNoStructuralAxeViolations(page);
  });

  test('keeps primary touch targets at least 44 pixels wide and tall', async ({ page }) => {
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    await page.setViewportSize({ width: 320, height: 640 });
    const expectTouchTarget = async (control: Locator) => {
      await expect(control).toBeVisible();
      const bounds = (await control.boundingBox())!;
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
    };

    await page.goto('/overview');
    await expectTouchTarget(page.getByRole('button', { name: /^Sort activity by/ }));
    await page.getByRole('link', { name: /Local Garden Coloring Book\s*Page 1, Coloring/ }).click();
    await page.getByRole('link', { name: 'Track the colors used for this page' }).click();
    await expectTouchTarget(page.getByRole('link', { name: 'Page 1', exact: true }));
    await expectTouchTarget(page.getByRole('tab', { name: 'Color strip', exact: true }));
    await expectTouchTarget(page.getByRole('tab', { name: 'Swatches', exact: true }));
    for (const name of ['Add photo', 'Add note', 'One', 'Start', 'Skip']) {
      await expectTouchTarget(page.getByRole('button', { name, exact: true }));
    }

    await page.goto('/notes');
    for (const name of ['Add note', 'Filter', 'All', 'Diamond paintings', 'Coloring pages']) {
      await expectTouchTarget(page.getByRole('button', { name, exact: true }));
    }

    await page.setViewportSize({ width: 375, height: 700 });
    await page.goto('/stats');
    await expectTouchTarget(page.getByRole('combobox', { name: 'Completion period' }));
    await page.getByText('Collection breakdown', { exact: true }).click();
    for (const name of ['Group Diamond paintings by', 'Group Coloring by']) {
      const group = page.getByRole('combobox', { name });
      await expectTouchTarget(group);
      await group.selectOption('tags');
      await expect(group).toHaveValue('tags');
    }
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
    const status = page.getByRole('button', { name: /^Status: All books \(\d+\)$/ });
    await status.click();
    const menu = page.getByRole('menu', { name: /^Status:/ });
    await expect(
      menu.getByRole('menuitemcheckbox', { name: /^All \d+$/, checked: true })
    ).toBeVisible();
    await pressEscape(page);
    await expect(status).toBeFocused();
    await status.click();
    await menu.getByRole('menuitemcheckbox', { name: /^In progress \d+$/ }).click();
    await expect(page.getByRole('button', { name: /^Status: In progress \(\d+\)$/ })).toBeVisible();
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
    await expect(diamondStatus).toHaveAccessibleName(/^Status: All projects \(\d+\)$/);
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
    await expect(diamondStatus).toHaveAccessibleName(/^Status: In progress \(\d+\)$/);
    await expect(page).toHaveURL(/status=progress/);
    await expectNoStructuralAxeViolations(page);
  });
});
