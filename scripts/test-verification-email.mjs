import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import { installPocketBase, POCKETBASE_VERSION } from './install-pocketbase.mjs';

const MIGRATION = '1797600000_verification_email_ignore_note.js';
const NOTE = "<p><i>If you didn't sign up, you can ignore this email.</i></p>\n";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const schemaJson = readFileSync(
  path.join(root, 'docs', 'pocketbase', 'collections.schema.json'),
  'utf8'
);
const canonicalBody = JSON.parse(schemaJson).find(collection => collection.name === 'users')
  .verificationTemplate.body;
assert.ok(canonicalBody.includes(NOTE), 'The schema must include the new line');
const previousBody = canonicalBody.replace(NOTE, '');
const editedBody = previousBody.replace('Hello,', 'Hi there,');

mkdirSync(path.join(root, '.tmp'), { recursive: true });
const runDir = mkdtempSync(path.join(root, '.tmp', 'verification-email-'));
const migrationsDir = path.join(runDir, 'migrations');

const withDatabase = (dataDir, action) => {
  const db = new DatabaseSync(path.join(dataDir, 'data.db'));
  try {
    return action(db);
  } finally {
    db.close();
  }
};

try {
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
  copyFileSync(path.join(root, 'pb_migrations', MIGRATION), path.join(migrationsDir, MIGRATION));

  for (const [label, liveBody, expectedBody] of [
    ['adds the line to the expected email', previousBody, canonicalBody],
    ['keeps an email edited in the dashboard', editedBody, editedBody],
  ]) {
    const dataDir = path.join(runDir, label);
    cpSync(baseDir, dataDir, { recursive: true });
    withDatabase(dataDir, db =>
      db
        .prepare(
          `UPDATE _collections SET options = json_set(options, '$.verificationTemplate.body', ?)
          WHERE name = 'users'`
        )
        .run(liveBody)
    );
    migrateUp(dataDir);
    const { body } = withDatabase(dataDir, db =>
      db
        .prepare(
          `SELECT json_extract(options, '$.verificationTemplate.body') AS body
          FROM _collections WHERE name = 'users'`
        )
        .get()
    );
    assert.equal(body, expectedBody, label);
  }

  console.log('verification email migration checks passed');
} finally {
  rmSync(runDir, { recursive: true, force: true });
}
