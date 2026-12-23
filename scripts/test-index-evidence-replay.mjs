#!/usr/bin/env node

// Real PocketBase replay checks for the production index inventory: an index
// the inventory lacks is excused only when a newer migration actually leaves
// that exact definition on the same collection.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  getFileSha256,
  installPocketBase,
  POCKETBASE_BASELINE_VERSION,
  POCKETBASE_VERSION,
} from './install-pocketbase.mjs';
import {
  applyDeployedMigrations,
  applyIndexInventory,
  readBaseMigrations,
  replayIndexEvidence,
  splitDeployedMigrations,
  upgradeDataDir,
} from './validate-pocketbase-upgrade.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const runRoot = path.join(root, '.tmp', 'index-evidence-replay');
mkdirSync(runRoot, { recursive: true });
const binary = await installPocketBase({
  version: POCKETBASE_BASELINE_VERSION,
  destination: path.join(
    root,
    '.tmp',
    'pocketbase-cache',
    POCKETBASE_BASELINE_VERSION,
    'pocketbase'
  ),
});

const boundary = '1700000000_boundary.js';
const statusIndex = "CREATE INDEX idx_notes_status ON notes (status) WHERE status = 'ACTIVE'";
const jobsIndex = 'CREATE INDEX idx_jobs_status ON jobs (status)';
const statusField = { name: 'status', type: 'text' };
const notes = { name: 'notes', type: 'base', fields: [statusField], indexes: [statusIndex] };
const migration = (up, down = '') => `migrate(
  app => {
    const notes = app.findCollectionByNameOrId('notes');
${up}
  },
  app => {
    const notes = app.findCollectionByNameOrId('notes');
${down}
  }
);
`;
const addStatusIndex = index => `    notes.indexes = [...notes.indexes, ${JSON.stringify(index)}];
    app.save(notes);`;

const withWorkDir = async run => {
  const workDir = mkdtempSync(path.join(runRoot, 'case-'));
  try {
    return await run(workDir);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
};

// Shared by the synthetic cases and the real schema: throws for any schema
// index that is neither in production nor created by a newer migration.
const checkSchemaIndexes = async ({ schema, inventory, migrations }) => {
  const replayedIndexes = await withWorkDir(workDir =>
    replayIndexEvidence({ schema, inventory, migrations, binary, workDir })
  );
  return applyIndexInventory(schema, inventory, { replayedIndexes });
};

const evidenceFor = ({ source, schema = [notes], name = '1800000000_case.js' }) =>
  checkSchemaIndexes({
    schema,
    inventory: { $inventoryThroughMigration: boundary, notes: [] },
    migrations: [
      { name: boundary, source: 'migrate(() => {}, () => {});\n' },
      { name, source },
    ],
  });

const rejected = {
  'no migration creates it': migration(''),
  'only a comment names it': migration(`    // ${addStatusIndex(statusIndex)}`),
  'an unused const holds it': migration(`    const sql = ${JSON.stringify(statusIndex)};`),
  'an uncalled function creates it': migration(
    `    function addIndex() {\n${addStatusIndex(statusIndex)}\n    }`
  ),
  'concatenation builds a different definition': migration(
    addStatusIndex('CREATE INDEX idx_notes_status ON notes (status)').replace(
      '"]',
      `" + " WHERE status != ''"]`
    )
  ),
  'the up step creates it and then removes it': migration(
    `${addStatusIndex(statusIndex)}\n    notes.indexes = [];\n    app.save(notes);`
  ),
  'the up step creates it and then drops it in SQL': migration(
    `${addStatusIndex(statusIndex)}\n    app.db().newQuery('DROP INDEX idx_notes_status').execute();`
  ),
  'SQL replaces it with different columns under the same name': migration(
    `${addStatusIndex(statusIndex)}\n    app.db().newQuery('DROP INDEX idx_notes_status').execute();\n    app.db().newQuery("CREATE INDEX idx_notes_status ON notes (id) WHERE status = 'ACTIVE'").execute();`
  ),
  'SQL replaces it with a unique index under the same name': migration(
    `${addStatusIndex(statusIndex)}\n    app.db().newQuery('DROP INDEX idx_notes_status').execute();\n    app.db().newQuery(${JSON.stringify(statusIndex.replace('CREATE INDEX', 'CREATE UNIQUE INDEX'))}).execute();`
  ),
  'SQL replaces it without the predicate under the same name': migration(
    `${addStatusIndex(statusIndex)}\n    app.db().newQuery('DROP INDEX idx_notes_status').execute();\n    app.db().newQuery('CREATE INDEX idx_notes_status ON notes (status)').execute();`
  ),
  'only the down step creates it': migration('', addStatusIndex(statusIndex)),
  'a quoted literal differs in case': migration(
    addStatusIndex("CREATE INDEX idx_notes_status ON notes (status) WHERE status = 'active'")
  ),
  'it is created on a different collection': migration(`    app.save(new Collection({
      type: 'base',
      name: 'others',
      fields: [{ name: 'status', type: 'text' }],
      indexes: [${JSON.stringify(statusIndex.replace(' ON notes ', ' ON others '))}],
    }));`),
};

for (const [label, source] of Object.entries(rejected)) {
  await assert.rejects(
    evidenceFor({ source }),
    /production index inventory lacks notes\.idx_notes_status/i,
    label
  );
}
await assert.rejects(
  evidenceFor({ source: migration(addStatusIndex(statusIndex)), name: '1600000000_old.js' }),
  /production index inventory lacks notes\.idx_notes_status/i,
  'an inventoried migration creates it'
);

assert.deepEqual(
  await evidenceFor({ source: migration(addStatusIndex(statusIndex)) }),
  [notes],
  'a newer migration creates an index production lacks'
);
assert.deepEqual(
  await evidenceFor({
    source: migration(
      addStatusIndex(statusIndex).replace(
        JSON.stringify(statusIndex),
        `${JSON.stringify(statusIndex.slice(0, 20))} + ${JSON.stringify(statusIndex.slice(20))}`
      )
    ),
  }),
  [notes],
  'executed concatenation that yields the exact definition'
);
const jobs = { name: 'jobs', type: 'base', fields: [statusField], indexes: [jobsIndex] };
assert.deepEqual(
  await evidenceFor({
    schema: [{ ...notes, indexes: [] }, jobs],
    source: migration(`    app.save(new Collection({
      type: 'base',
      name: 'jobs',
      fields: [{ name: 'status', type: 'text' }],
      indexes: [${JSON.stringify(jobsIndex)}],
    }));`),
  }),
  [{ ...notes, indexes: [] }, jobs],
  'a collection created after the boundary'
);

// A production index the base schema lacks is carried into the previous
// schema only while the newer base migrations leave it in place.
const legacyIndex = 'CREATE INDEX idx_notes_legacy ON notes (status)';
const productionOnlyAfter = source =>
  checkSchemaIndexes({
    schema: [{ ...notes, indexes: [] }],
    inventory: { $inventoryThroughMigration: boundary, notes: [legacyIndex] },
    migrations: [{ name: '1800000000_case.js', source }],
  });
assert.deepEqual(
  await productionOnlyAfter(
    migration(`    notes.indexes = notes.indexes.filter(index => !index.includes('idx_notes_legacy'));
    app.save(notes);`)
  ),
  [{ ...notes, indexes: [] }],
  'a newer base migration drops a production-only index'
);
assert.deepEqual(
  await productionOnlyAfter(migration('')),
  [{ ...notes, indexes: [legacyIndex] }],
  'a production-only index survives the newer base migrations'
);

// Production can apply a migration before it reaches the base branch, which
// puts the inventory boundary ahead of the base schema.
const priorityIndex = 'CREATE INDEX idx_notes_priority ON notes (priority)';
const addPriority = {
  name: '1800000000_priority.js',
  source: migration(`    notes.fields.add(new TextField({ name: 'priority' }));
    notes.indexes = [...notes.indexes, ${JSON.stringify(priorityIndex)}];
    app.save(notes);`),
};
const aheadInventory = {
  $inventoryThroughMigration: addPriority.name,
  notes: [statusIndex, priorityIndex],
};
assert.deepEqual(
  splitDeployedMigrations(
    ['pb_migrations/1700000000_pending.js', `pb_migrations/${addPriority.name}`],
    aheadInventory
  ),
  {
    deployed: [`pb_migrations/${addPriority.name}`],
    pending: ['pb_migrations/1700000000_pending.js'],
  },
  'only the inventory boundary migration counts as already deployed'
);
const [deployedNotes] = applyIndexInventory(
  (
    await withWorkDir(workDir =>
      applyDeployedMigrations({ schema: [notes], migrations: [addPriority], binary, workDir })
    )
  ).filter(collection => collection.name === 'notes'),
  aheadInventory
);
assert.ok(
  deployedNotes.fields.some(field => field.name === 'priority'),
  'the deployed migration adds the column its production index needs'
);
assert.ok(deployedNotes.indexes.includes(priorityIndex), 'the production index is kept');

const inventory = JSON.parse(
  readFileSync(path.join(root, 'scripts/fixtures/production-index-inventory.json'), 'utf8')
);
const schema = JSON.parse(
  readFileSync(path.join(root, 'docs/pocketbase/collections.schema.json'), 'utf8')
);
await checkSchemaIndexes({
  schema,
  inventory,
  migrations: readBaseMigrations({ baseCommit: 'HEAD' }),
});

// macOS can kill an executable whose file was overwritten after it ran, so the
// upgrade must leave the baseline executable that seeded the data untouched.
await withWorkDir(async workDir => {
  const dataDir = path.join(workDir, 'data');
  const migrationDir = path.join(workDir, 'migrations');
  mkdirSync(migrationDir);
  writeFileSync(
    path.join(migrationDir, '1800000000_case.js'),
    `migrate(app => {
  app.save(new Collection({ type: 'base', name: 'upgrade_marker' }));
});
`
  );
  await upgradeDataDir({
    baselineBinary: binary,
    currentBinary: await installPocketBase({
      destination: path.join(root, '.tmp', 'pocketbase-cache', POCKETBASE_VERSION, 'pocketbase'),
    }),
    dataDir,
    schema: applyIndexInventory(schema, inventory, {
      replayedIndexes: Object.fromEntries(schema.map(({ name, indexes }) => [name, indexes])),
    }),
    migrationDir,
    logsDir: workDir,
  });
  assert.equal(
    getFileSha256(path.join(dataDir, 'pocketbase')),
    getFileSha256(binary),
    'the upgrade overwrote the baseline executable after it ran'
  );
});

console.log(
  'Index inventory evidence: replay rejects dead, dropped, rollback-only and mismatched creates and accepts real forward creates.'
);
