import { expect, test, type Locator } from '@playwright/test';

for (const [width, height] of [
  [1071, 1030],
  [1280, 800],
  [1024, 800],
  [768, 800],
  [320, 844],
  [390, 844],
  [480, 844],
  [540, 844],
  [600, 844],
  [1536, 900],
]) {
  test(`overview project identity at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/e2e/fixtures/overview-layout/index.html');
    const links = page.getByRole('region', { name: 'In progress' }).getByRole('link');
    await expect(links).toHaveCount(4);
    await page.evaluate(() => document.fonts.ready);
    if (process.env.OVERVIEW_SCREENSHOTS)
      await page.screenshot({
        path: `${process.env.OVERVIEW_SCREENSHOTS}/${width}.png`,
        fullPage: true,
      });
    const rows = page.getByRole('listitem');
    const moreButton = (row: Locator) => row.getByRole('button', { name: /^More actions for / });
    const moreX = (await moreButton(rows.first()).boundingBox())!.x;
    for (const row of await rows.all()) {
      const link = row.getByRole('link');
      const title = link.getByText(/Rainbow Mini|NASA|Smithsonian|Summer Garden/);
      const subtitle = link.getByText('Layout test project');
      const activity = link.getByText('Updated today');
      await expect(row.getByRole('button')).toHaveCount(1);
      await expect(activity).toBeVisible();
      await expect(link).toHaveAccessibleName(/Rainbow Mini|NASA|Smithsonian|Summer Garden/);
      const titleBox = (await title.boundingBox())!;
      const subtitleBox = (await subtitle.boundingBox())!;
      const activityBox = (await activity.boundingBox())!;
      const moreBox = (await moreButton(row).boundingBox())!;
      expect(titleBox.width).toBeGreaterThanOrEqual(120);
      expect(titleBox.height).toBeGreaterThan(0);
      expect(activityBox.y).toBeGreaterThanOrEqual(subtitleBox.y + subtitleBox.height);
      expect(Math.abs(activityBox.x - titleBox.x)).toBeLessThan(1);
      expect(Math.abs(moreBox.x - moreX)).toBeLessThan(1);
      expect(moreBox.height).toBeGreaterThanOrEqual(44);
      expect(moreBox.x).toBeGreaterThanOrEqual(titleBox.x + titleBox.width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    await links.nth(1).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#project-0$/);
  });
}

test('scrolling a focused swipe action closed returns focus to its project', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 300 });
  await page.goto('/e2e/fixtures/overview-layout/index.html');
  const row = page.getByRole('listitem').first();
  const link = row.getByRole('link');
  await link.scrollIntoViewIfNeeded();
  const { x, y } = (await link.boundingBox())!;
  await page.mouse.move(x + 160, y + 24);
  await page.mouse.down();
  await page.mouse.move(x + 16, y + 24, { steps: 8 });
  await page.mouse.up();
  const photo = row.getByRole('button', { name: /^Photo / });
  await photo.focus();
  await expect(photo).toBeFocused();
  await page.mouse.wheel(0, 90);
  await expect(photo).toBeHidden();
  await expect(link).toBeFocused();
});

test('holding a project opens More without following the link on release', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await page.goto('/e2e/fixtures/overview-layout/index.html');
  const row = page.getByRole('listitem').first();
  const link = row.getByRole('link');
  await link.scrollIntoViewIfNeeded();
  const { x, y } = (await link.boundingBox())!;
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: x + 35, y: y + 25 }],
  });
  const log = page.getByRole('menuitem', { name: 'Log progress' });
  await expect(log).toBeVisible();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(log).toBeVisible();
  // Chromium can omit the compatibility click after a long press.
  await page
    .getByRole('link', { includeHidden: true })
    .first()
    .dispatchEvent('click', { detail: 1 });
  await page.keyboard.press('Escape');
  await expect(row.getByRole('button', { name: /^More actions for / })).toBeFocused();
  await expect(page).toHaveURL(/index\.html$/);
});

test('a right swipe on the thumbnail leaves the project closed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/e2e/fixtures/overview-layout/index.html');
  const row = page.getByRole('listitem').first();
  const thumbnail = row.getByRole('presentation');
  await expect(thumbnail).toBeVisible();
  const { x, y } = (await thumbnail.boundingBox())!;
  await page.mouse.move(x + 20, y + 20);
  await page.mouse.down();
  await page.mouse.move(x + 160, y + 20, { steps: 12 });
  await page.mouse.up();
  await expect(row.getByRole('button')).toHaveCount(1);
  await expect(row.getByRole('link')).toBeInViewport();
  await expect(page).toHaveURL(/index\.html$/);
});

test('a single pinned project can open More after swiping left', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/e2e/fixtures/overview-layout/index.html?pinned');
  const pinned = page.getByRole('region', { name: 'Pinned' });
  const { x, y, height } = (await pinned.getByRole('link').boundingBox())!;
  await page.mouse.move(x + 185, y + 28);
  await page.mouse.down();
  await page.mouse.move(x + 25, y + 28, { steps: 10 });
  await page.mouse.up();
  await expect(pinned.getByRole('button', { name: /^Photo for/ })).toBeInViewport();
  const more = pinned.getByRole('button', { name: /^More actions/ });
  await expect(more).toBeInViewport({ ratio: 0.99 });
  await expect(more).toBeEnabled();
  expect((await pinned.getByRole('link').boundingBox())!.height).toBe(height);
  await more.click();
  await expect(page.getByRole('menuitem', { name: 'Pause' })).toBeVisible();
});

test('changing the pin count keeps the progress dialog open', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/e2e/fixtures/overview-layout/index.html?pinned');
  const pinned = page.locator('section[aria-labelledby=home-pinned]');
  await pinned.getByRole('button', { name: /^More actions/ }).click();
  await page.getByRole('menuitem', { name: 'Log progress' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // Simulate a pin refresh from another tab without moving focus out of the dialog.
  for (const count of [2, 1]) {
    await page.getByText('Toggle second pin').evaluate(element => (element as HTMLElement).click());
    await expect(pinned.getByRole('link', { includeHidden: true })).toHaveCount(count);
    await expect(dialog).toBeVisible();
  }
});

test('rotating to portrait keeps the photo and caption when the fifth project collapses', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto('/e2e/fixtures/overview-layout/index.html?rotation');
  await page.getByRole('button', { name: 'More actions for Blue Meadow' }).click();
  await page.getByRole('menuitem', { name: 'Log progress' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type=file]').setInputFiles('e2e/fixtures/portrait-cover.jpg');
  await page.getByRole('button', { name: 'Skip crop' }).click();
  const photo = dialog.getByAltText('Selected upload preview');
  await expect(photo).toBeVisible();
  const caption = dialog.getByRole('textbox', { name: 'Progress note content' });
  await caption.fill('Finished the sky');
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.getByText('Show all (5)')).toBeVisible();
  await expect(photo).toBeVisible();
  await expect(caption).toHaveText('Finished the sky');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Show all (5)' })).toBeFocused();
});
