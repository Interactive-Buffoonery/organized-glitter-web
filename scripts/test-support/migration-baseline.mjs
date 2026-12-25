import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { installPocketBase, POCKETBASE_VERSION } from '../install-pocketbase.mjs';

export async function migrationBaseline(root, runDir, schemaJson, migration) {
  const migrationsDir = path.join(runDir, 'migrations');
  mkdirSync(migrationsDir);
  writeFileSync(
    path.join(migrationsDir, '1700000000_import_canonical_schema.js'),
    `migrate(app => app.importCollectionsByMarshaledJSON(${JSON.stringify(schemaJson)}, false));`
  );
  const binary = await installPocketBase({
    destination: path.join(root, '.tmp', 'pocketbase-cache', POCKETBASE_VERSION, 'pocketbase'),
  });
  const migrateUp = dataDir => {
    const result = spawnSync(
      binary,
      ['migrate', 'up', `--dir=${dataDir}`, `--migrationsDir=${migrationsDir}`],
      { encoding: 'utf8' }
    );
    assert.equal(result.status, 0, result.stderr || result.stdout);
  };

  const baseDir = path.join(runDir, 'base');
  migrateUp(baseDir);
  copyFileSync(path.join(root, 'pb_migrations', migration), path.join(migrationsDir, migration));
  return { baseDir, migrateUp };
}
