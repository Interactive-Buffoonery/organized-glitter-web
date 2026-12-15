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
  await page.mouse.move(x + 16, y + 24);
  await page.mouse.down();
  await page.mouse.move(x + 150, y + 24, { steps: 8 });
  await page.mouse.up();
  const pause = row.getByRole('button', { name: /^Pause / });
  await pause.focus();
  await expect(pause).toBeFocused();
  await page.mouse.wheel(0, 90);
  await expect(pause).toBeHidden();
  await expect(link).toBeFocused();
});
