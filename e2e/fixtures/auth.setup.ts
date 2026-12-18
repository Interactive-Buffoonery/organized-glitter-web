/**
 * Auth setup: log in once per test run, persist storage state, reuse in all
 * downstream tests via `storageState`.
 *
 * This file is registered as a Playwright "setup" project in
 * playwright.config.ts. Other test projects depend on it, so it always runs
 * first and the storage state it writes is ready by the time route-mount
 * tests start.
 *
 * Why real UI login rather than injecting a cookie:
 * We want to know that the app's own login flow works end-to-end every run.
 * Injecting PocketBase auth tokens directly would skip the /login page,
 * which is itself one of the routes we care about not regressing.
 *
 * The runner supplies credentials for the selected backend.
 */

import { test as setup, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
export const STORAGE_STATE = process.env.E2E_STORAGE_STATE
  ? path.resolve(rootDir, process.env.E2E_STORAGE_STATE)
  : path.join(rootDir, 'e2e', '.auth', 'user.json');

setup('authenticate via real login form', async ({ page }) => {
  const { E2E_TEST_EMAIL: email, E2E_TEST_PASSWORD: password } = process.env;
  if (!email || !password)
    throw new Error('Missing E2E_TEST_EMAIL or E2E_TEST_PASSWORD for the selected database');

  await page.goto('/login');

  // The login page exposes role=textbox for Email / Password with visible
  // labels. Using getByLabel keeps this resilient to input-type changes.
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();

  // Successful login redirects to /overview. That's the documented default
  // destination (see DEFAULT_AUTH_REDIRECT in src/utils/auth/redirects.ts).
  // A user coming from a protected route would instead be redirected back
  // to wherever they were, via the `state.from` mechanism — but from a
  // cold /login visit the contract is /overview.
  await page.waitForURL(/\/overview(\?|$)/, { timeout: 15_000 });

  // Confirm Overview actually rendered (not just that the URL changed).
  // The Overview welcome heading starts with "Welcome back, " followed by
  // the username — partial-match so the specific E2E username doesn't matter.
  await expect(page.getByRole('heading', { name: /^Welcome back,/ })).toBeVisible();

  await page.context().storageState({ path: STORAGE_STATE });
});
