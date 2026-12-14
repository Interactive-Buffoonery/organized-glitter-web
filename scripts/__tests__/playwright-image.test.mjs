import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { expect, it } from 'vitest';
import { lockedPlaywrightVersion } from '../resolve-playwright-image.mjs';

it('resolves the browser image from the lockfile without installing project dependencies', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  const job = workflow.split('  browser-image:')[1].split('  backend-validation:')[0];
  expect(job).toContain('uses: pnpm/action-setup@');
  expect(job).not.toMatch(/setup-project|pnpm install/);
  const fixture = mkdtempSync(join(tmpdir(), 'playwright-lock-'));
  try {
    const lockfile = join(fixture, 'pnpm-lock.yaml');
    copyFileSync('package.json', join(fixture, 'package.json'));
    copyFileSync('pnpm-lock.yaml', lockfile);
    const importer = parse(readFileSync(lockfile, 'utf8')).importers['.'];
    expect(lockedPlaywrightVersion(fixture)).toBe(
      importer.devDependencies['@playwright/test'].version
    );
    writeFileSync(lockfile, "lockfileVersion: '9.0'\nimporters:\n  .: {}\n");
    expect(() => lockedPlaywrightVersion(fixture)).toThrow(/@playwright\/test.*pnpm-lock.yaml/);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
