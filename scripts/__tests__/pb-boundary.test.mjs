import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';

it('reports only bindings from the PocketBase import itself', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'pb-boundary-'));
  try {
    mkdirSync(path.join(root, 'scripts'));
    mkdirSync(path.join(root, 'src'));
    const script = path.join(root, 'scripts/check-pb-boundary.sh');
    copyFileSync('scripts/check-pb-boundary.sh', script);
    writeFileSync(
      path.join(root, 'src/helper.ts'),
      `import { pb } from './example';
import { getFileUrl } from '@/lib/pocketbase';`
    );
    writeFileSync(
      path.join(root, 'src/raw.ts'),
      `import {
  pb as client,
} from '@/lib/pocketbase';`
    );
    const result = spawnSync('bash', [script], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stdout.match(/src\/\w+\.ts/g)).toStrictEqual(['src/raw.ts']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
