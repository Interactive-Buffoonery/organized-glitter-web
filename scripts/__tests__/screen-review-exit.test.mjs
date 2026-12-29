import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';

it.each(['playwright', 'report'])('fails screen review when %s is terminated', stage => {
  const root = mkdtempSync(path.join(tmpdir(), 'screen-review-'));
  try {
    const dir = path.join(root, 'e2e/screen-review');
    mkdirSync(dir, { recursive: true });
    symlinkSync(path.resolve('node_modules'), path.join(root, 'node_modules'), 'dir');
    copyFileSync('e2e/screen-review/run.mjs', path.join(dir, 'run.mjs'));
    // Substitute the commands to signal just one child without launching browsers or touching artifacts.
    writeFileSync(path.join(dir, 'reset-artifacts.mjs'), '');
    writeFileSync(
      path.join(root, 'pnpm'),
      stage === 'playwright' ? '#!/bin/sh\nkill -TERM $$' : '#!/bin/sh\nexit 0',
      { mode: 0o755 }
    );
    writeFileSync(
      path.join(dir, 'generate-report.mjs'),
      stage === 'report' ? "process.kill(process.pid, 'SIGTERM')" : ''
    );
    const result = spawnSync(process.execPath, [path.join(dir, 'run.mjs')], {
      env: { PATH: root, CI: 'false' },
    });
    expect(result.status).toBe(1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
