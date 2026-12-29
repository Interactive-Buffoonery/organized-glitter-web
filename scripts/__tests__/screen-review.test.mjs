import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';

it('discovers the screen atlas on all three review projects', () => {
  const result = spawnSync(
    process.execPath,
    [
      'node_modules/@playwright/test/cli.js',
      'test',
      '--list',
      '--reporter=list',
      '--project=screen-review-desktop',
      '--project=screen-review-mobile-chrome',
      '--project=screen-review-mobile-safari',
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, E2E_SCREEN_REVIEW: '1', VITE_POCKETBASE_URL: 'http://127.0.0.1:8090' },
    }
  );
  expect(result.status, result.stderr).toBe(0);
  for (const project of ['desktop', 'mobile-chrome', 'mobile-safari']) {
    expect(result.stdout).toContain(
      `[screen-review-${project}] › screen-review/screen-review.spec.ts`
    );
  }
});
