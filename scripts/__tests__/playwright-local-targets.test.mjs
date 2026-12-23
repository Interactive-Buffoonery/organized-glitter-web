import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  previewOverrides,
  branchPreview,
  devBackend,
  testBackend,
  checkApp,
  allowRequest,
} from '../e2e-targets.mjs';

const binDir = mkdtempSync(path.join(tmpdir(), 'og-local-playwright-'));
const pnpmStub = path.join(binDir, 'pnpm');
writeFileSync(pnpmStub, '#!/bin/sh\necho playwright-stub-started\n');
chmodSync(pnpmStub, 0o755);

function runLocalSuite(overrides) {
  return spawnSync(process.execPath, ['scripts/run-playwright-a11y-local.mjs'], {
    encoding: 'utf8',
    env: {
      PATH: binDir,
      VITE_POCKETBASE_URL: 'http://127.0.0.1:8090',
      E2E_APP_URL: 'http://localhost:3000',
      E2E_TEST_EMAIL: 'local@example.test',
      E2E_TEST_PASSWORD: 'local-test-password',
      ...overrides,
    },
  });
}

describe('local accessibility target safety', () => {
  it.each(['https://backend.example.test', 'http://local-user:local-secret@localhost:8090'])(
    'refuses a nonlocal or unsafe backend before starting Playwright: %s',
    url => {
      const result = runLocalSuite({ VITE_POCKETBASE_URL: url });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('VITE_POCKETBASE_URL');
      expect(result.stdout).not.toContain('playwright-stub-started');
      expect(result.stderr).not.toContain('local-secret');
    }
  );

  it('refuses a remote app override before starting Playwright', () => {
    const result = runLocalSuite({ E2E_APP_URL: 'https://app.example.test' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('E2E_APP_URL');
    expect(result.stdout).not.toContain('playwright-stub-started');
  });
});

describe('E2E database boundary', () => {
  it('preserves the release rehearsal and isolates branch previews', () => {
    expect(branchPreview('https://organized-glitter-dev.view.fast')).toBe(false);
    expect(branchPreview('https://organized-glitter-dev--v3.view.fast')).toBe(false);
    expect(branchPreview('https://organizedglitter.app')).toBe(false);
    expect(branchPreview('https://organized-glitter-kits.view.fast')).toBe(true);
    expect(previewOverrides('https://organized-glitter-collections.space.fast')).toEqual({
      VITE_POCKETBASE_URL: devBackend,
      VITE_DEPLOYMENT_ENVIRONMENT: 'preview',
    });
    const production = { VITE_POCKETBASE_URL: 'https://data.organizedglitter.app' };
    expect({
      ...production,
      ...previewOverrides('https://organized-glitter-kits.view.fast'),
    }).toEqual({
      VITE_POCKETBASE_URL: devBackend,
      VITE_DEPLOYMENT_ENVIRONMENT: 'preview',
    });
    for (const site of [
      'https://beta.organizedglitter.app',
      'https://organized-glitter-dev.view.fast',
      'https://organized-glitter-dev.space.fast',
      'https://organized-glitter-web.space.fast',
      'https://organizedglitter.app',
    ]) {
      expect({ ...production, ...previewOverrides(site) }).toEqual(production);
    }
    expect(testBackend()).toBe('https://ogdev.serabi.dev');
    expect(testBackend('http://127.0.0.1:8090')).toBe('http://127.0.0.1:8090');
    expect(() => testBackend(devBackend, true)).toThrow();
  });

  it.each([
    'https://data.organizedglitter.app',
    'https://ogdev.serabi.dev.example.com',
    'https://user@ogdev.serabi.dev',
    'http://ogdev.serabi.dev',
    'https://ogdev.serabi.dev:8080',
    'https://ogdev.serabi.dev/path',
    '',
  ])('rejects unsafe backend %s', url => {
    expect(() => testBackend(url)).toThrow();
  });

  it('blocks a preview wired to production before login', () => {
    const app = 'https://organized-glitter-kits.view.fast';
    expect(() => checkApp('https://organized-glitter-dev.view.fast', true)).toThrow();
    expect(() => checkApp('https://organizedglitter.app', false)).toThrow();
    expect(() => checkApp('https://unrelated.view.fast', true)).toThrow();
    expect(checkApp(app, true)).toBe(app);
    expect(allowRequest(app + '/login', app)).toBe(true);
    expect(allowRequest(devBackend + '/api/collections/users/auth-with-password', app)).toBe(true);
    expect(
      allowRequest(
        'https://data.organizedglitter.app/api/collections/users/auth-with-password',
        app
      )
    ).toBe(false);
  });
});
