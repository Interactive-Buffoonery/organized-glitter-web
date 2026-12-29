/**
 * Why real UI login rather than injecting a cookie:
 * We want to know that the app's own login flow works end-to-end every run.
 * Injecting PocketBase auth tokens directly would skip the /login page,
 * which is itself one of the routes we care about not regressing.
 */

import { test as setup, expect } from '@playwright/test';
import { storageStatePath } from '../hosted/storage-state';

export const STORAGE_STATE = storageStatePath();

setup('authenticate via real login form', async ({ page }) => {
  const { E2E_TEST_EMAIL: email, E2E_TEST_PASSWORD: password } = process.env;
  if (!email || !password)
    throw new Error('Missing E2E_TEST_EMAIL or E2E_TEST_PASSWORD for the selected database');

  await page.goto('/login');

  // The login page exposes role=textbox for Email / Password with visible
  // labels. Using getByLabel keeps this resilient to input-type changes.
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  // Successful login redirects to /overview. That's the documented default
  // destination (see DEFAULT_AUTH_REDIRECT in src/utils/auth/redirects.ts).
  await page.waitForURL(/\/overview(\?|$)/, { timeout: 15_000 });

  // Confirm Overview actually rendered (not just that the URL changed).
  // The Overview welcome heading starts with "Welcome back, " followed by
  // the username — partial-match so the specific E2E username doesn't matter.
  await expect(page.getByRole('heading', { name: /^Welcome back,/ })).toBeVisible();

  await page.context().storageState({ path: STORAGE_STATE });
});
