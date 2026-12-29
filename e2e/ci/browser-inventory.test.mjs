import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { browserSpecInventory } from './browser-inventory.mjs';

const e2eDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('classifies every Playwright spec exactly once', async () => {
  const files = (await readdir(e2eDir, { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile() && entry.name.endsWith('.spec.ts'))
    .map(entry => path.join(entry.parentPath, entry.name))
    .map(file => path.relative(e2eDir, file).split(path.sep).join('/'))
    .sort();
  const classified = Object.values(browserSpecInventory).flat().sort();

  assert.deepEqual(classified, [...new Set(classified)], 'inventory contains duplicate specs');
  assert.deepEqual(classified, files);
});
