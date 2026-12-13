import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { lockedPlaywrightVersion } from '../resolve-playwright-image.mjs';

it('resolves the browser image from the lockfile without installing project dependencies', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  const job = workflow.split('  browser-image:')[1].split('  backend-validation:')[0];
  expect(job).toContain('uses: pnpm/action-setup@');
  expect(job).not.toMatch(/setup-project|pnpm install/);
  const installed = JSON.parse(readFileSync('node_modules/@playwright/test/package.json', 'utf8'));
  expect(lockedPlaywrightVersion()).toBe(installed.version);
});
