import { expect, test } from '@playwright/test';

test('a controlling service worker preserves route and missing-page responses', async ({
  page,
  context,
}) => {
  const backendOrigins: string[] = [];
  await context.route('**/api/collections/**', async route => {
    backendOrigins.push(new URL(route.request().url()).origin);
    await route.fulfill({
      json: { password: { enabled: true }, oauth2: { enabled: false, providers: [] } },
    });
  });
  await page.goto('/login');
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  for (const [path, status, fromWorker] of [
    ['/login?returnTo=%2Foverview', 200, true],
    ['/not-a-real-cutover-route?source=pwa', 404, false],
    ['/projects/example/not-a-route', 404],
    ['/updates/removed-post/?source=pwa', 404, false],
    ['/assets/missing-cutover.js', 404],
  ] as const) {
    const tab = await context.newPage();
    try {
      const response = await tab.goto(path);
      expect(response?.status(), path).toBe(status);
      if (fromWorker !== undefined) expect(response?.fromServiceWorker(), path).toBe(fromWorker);
    } finally {
      await tab.close();
    }
  }

  for (const route of ['/about', '/links', '/privacy', '/terms']) {
    const publicPage = await context.newPage();
    try {
      const response = await publicPage.goto(`${route}/`);
      expect(response?.status()).toBe(200);
      expect(response?.fromServiceWorker()).toBe(false);
      await expect(publicPage.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        new URL(route, 'http://localhost:4183').href
      );
    } finally {
      await publicPage.close();
    }
  }

  expect(backendOrigins.length).toBeGreaterThan(0);
  expect(backendOrigins.every(origin => origin === 'http://localhost:4183')).toBe(true);
});

test('iOS Home Screen installs allow the gradient behind the status bar', async ({ page }) => {
  for (const path of ['/', '/login']) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
        'content',
        /viewport-fit=cover/
      );
      await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute(
        'content',
        'yes'
      );
      await expect(
        page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')
      ).toHaveAttribute('content', 'black-translucent');
    });
  }
});
