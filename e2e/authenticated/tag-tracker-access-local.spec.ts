import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import PocketBase from 'pocketbase';

import { assertLocalE2ETargets } from '../fixtures/local-safety';

const appUrl = process.env.E2E_APP_URL ?? 'http://localhost:3000';
const pocketBaseUrl = process.env.VITE_POCKETBASE_URL ?? 'http://localhost:8090';

test.use({
  serviceWorkers: 'block',
  storageState: { cookies: [], origins: [] },
  trace: 'off',
  video: 'off',
  screenshot: 'off',
});

test('manages each enabled tag vocabulary through Manage Lists and the old URL', async ({
  page,
}) => {
  test.setTimeout(60_000);
  assertLocalE2ETargets({ appUrl, pocketBaseUrl, specName: 'Tag lists by tracker' });
  const adminEmail = process.env.E2E_DELETION_ADMIN_EMAIL;
  const adminPassword = process.env.E2E_DELETION_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) throw new Error('Missing disposable backend credentials.');

  const admin = new PocketBase(pocketBaseUrl);
  await admin.collection('_superusers').authWithPassword(adminEmail, adminPassword);
  const email = `tracker-tags-${randomUUID()}@localhost.test`;
  const password = randomUUID();
  const user = await admin.collection('users').create({
    email,
    password,
    passwordConfirm: password,
    username: 'Tag fixture',
    verified: true,
  });

  try {
    const settings = await admin.collection('user_dashboard_settings').create({
      user: user.id,
      vertical_enabled: { diamond_painting: false, coloring_books: true },
    });
    // TEMP-DIAG(#331): remove before merge.
    const diagEvents: string[] = [];
    const diagStart = Date.now();
    const stamp = () => `+${Date.now() - diagStart}ms`;
    page.on('request', request => {
      if (request.url().includes('/api/'))
        diagEvents.push(`${stamp()} -> ${request.method()} ${new URL(request.url()).pathname}`);
    });
    page.on('response', response => {
      if (response.url().includes('/api/'))
        diagEvents.push(
          `${stamp()} <- ${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`
        );
    });
    page.on('console', message =>
      diagEvents.push(`${stamp()} console.${message.type()}: ${message.text().slice(0, 300)}`)
    );
    page.on('framenavigated', frame => {
      if (frame === page.mainFrame())
        diagEvents.push(`${stamp()} nav ${new URL(frame.url()).pathname}`);
    });
    const dumpDiagnostics = async (name: string) => {
      const [diamondTags, coloringTags] = await Promise.all([
        admin
          .collection('tags')
          .getFullList({ filter: admin.filter('user = {:userId}', { userId: user.id }) }),
        admin
          .collection('coloring_tags')
          .getFullList({ filter: admin.filter('user = {:userId}', { userId: user.id }) }),
      ]);
      console.log(`[TEMP-DIAG] missing "${name}" at ${stamp()} url=${page.url()}`);
      console.log(
        `[TEMP-DIAG] server tags=${JSON.stringify(diamondTags.map(tag => tag.name))} coloring_tags=${JSON.stringify(coloringTags.map(tag => tag.name))}`
      );
      console.log(
        `[TEMP-DIAG] aria:\n${await page
          .locator('body')
          .ariaSnapshot()
          .catch(error => String(error))}`
      );
      console.log(`[TEMP-DIAG] events:\n${diagEvents.join('\n')}`);
    };
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page).toHaveURL(/\/overview(?:\?|$)/);

    const addTag = async (name: string, craft?: string) => {
      await page.getByRole('button', { name: 'Add tag', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Add tag' });
      if (craft) {
        await dialog.getByRole('combobox', { name: 'Craft' }).click();
        await page.getByRole('option', { name: craft, exact: true }).click();
      } else {
        await expect(dialog.getByRole('combobox', { name: 'Craft' })).toHaveCount(0);
      }
      await dialog.getByRole('textbox', { name: /tag name/i }).fill(name);
      await dialog.getByRole('button', { name: 'Add tag', exact: true }).click();
      await expect(dialog).toBeHidden();
      try {
        await expect(page.getByText(name, { exact: true })).toBeVisible();
      } catch (error) {
        await dumpDiagnostics(name);
        throw error;
      }
    };

    await page.goto('/options');
    const tagsLink = page
      .getByRole('navigation', { name: 'Lists' })
      .getByRole('link', { name: 'Tags' });
    await expect(tagsLink).toBeVisible();
    await tagsLink.click();
    await addTag('Coloring fixture tag');
    await page.goto('/tags');
    await expect(page).toHaveURL(/\/options\/tags$/);
    await expect(page.getByText('Coloring fixture tag', { exact: true })).toBeVisible();

    await admin.collection('user_dashboard_settings').update(settings.id, {
      vertical_enabled: { diamond_painting: true, coloring_books: false },
    });
    await page.goto('/tags');
    await expect(page).toHaveURL(/\/options\/tags$/);
    await expect(page.getByText('Coloring fixture tag', { exact: true })).toHaveCount(0);
    await addTag('Diamond fixture tag');

    await admin.collection('user_dashboard_settings').update(settings.id, {
      vertical_enabled: { diamond_painting: true, coloring_books: true },
    });
    await page.goto('/options/tags');
    await expect(page.getByText('Coloring fixture tag', { exact: true })).toBeVisible();
    await expect(page.getByText('Diamond fixture tag', { exact: true })).toBeVisible();
    await addTag('Dual tracker coloring tag', 'Coloring');
    const tags = await admin.collection('coloring_tags').getFullList({
      filter: admin.filter('user = {:userId}', { userId: user.id }),
    });
    expect(tags.map(tag => tag.name).sort()).toStrictEqual([
      'Coloring fixture tag',
      'Dual tracker coloring tag',
    ]);
  } finally {
    await admin.collection('users').delete(user.id);
  }
});
