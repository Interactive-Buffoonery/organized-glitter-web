#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import net from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  installPocketBase,
  POCKETBASE_BASELINE_VERSION,
  POCKETBASE_VERSION,
} from './install-pocketbase.mjs';
import { upsertLocalPocketBaseSuperuser } from './upsert-local-pocketbase-superuser.mjs';

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const schemaPath = 'docs/pocketbase/collections.schema.json';
const indexInventoryPath = 'scripts/fixtures/production-index-inventory.json';
const runRoot = path.join(rootDir, '.tmp', 'pocketbase-upgrade');
const adminEmail = 'upgrade-admin@localhost.test';
const adminPassword = 'upgrade-test-password-123';
const sentinelUserId = 'upgradeuser0001';

const getArgValue = (argv, name) => {
  const argument = argv.find(value => value.startsWith(`${name}=`));
  return argument?.slice(name.length + 1);
};

export function resolveBaseRef(argv, env = process.env) {
  const baseRef =
    getArgValue(argv, '--base-ref') ||
    env.CI_BASE_SHA ||
    env.GITHUB_BASE_SHA ||
    env.GITHUB_EVENT_BEFORE ||
    'origin/main';
  if (!baseRef || /^0+$/.test(baseRef)) {
    throw new Error(
      'PocketBase upgrade validation needs a real base commit; the push before SHA is missing.'
    );
  }
  return baseRef;
}

const git = args => {
  const result = spawnSync('git', args, { cwd: rootDir, encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${(result.stderr || '').trim()}`);
  }
  return result.stdout;
};

export function isBootstrapBaseline(baseCommit, gitFn = git) {
  return (
    !gitFn(['ls-tree', '--name-only', baseCommit]).trim() &&
    !gitFn(['show', '-s', '--format=%P', baseCommit]).trim()
  );
}

export function parseChangedPaths(output) {
  return output
    .trim()
    .split('\n')
    .filter(Boolean)
    .map(line => {
      const [status, firstPath, secondPath] = line.split('\t');
      return { path: secondPath || firstPath, previousPath: secondPath ? firstPath : null, status };
    });
}

export function collectUpgradeChanges({ baseCommit, gitFn = git }) {
  const tracked = parseChangedPaths(
    gitFn(['diff', '--name-status', baseCommit, '--', schemaPath, 'pb_migrations'])
  );
  const untrackedMigrations = gitFn([
    'ls-files',
    '--others',
    '--exclude-standard',
    '--',
    'pb_migrations/*.js',
  ])
    .trim()
    .split('\n')
    .filter(Boolean);
  const knownPaths = new Set(tracked.flatMap(change => [change.path, change.previousPath]));

  return [
    ...tracked,
    ...untrackedMigrations
      .filter(filePath => !knownPaths.has(filePath))
      .map(filePath => ({ path: filePath, previousPath: null, status: 'A' })),
  ];
}

export function classifyUpgradeChanges(changes) {
  const migrationChanges = changes.filter(
    change =>
      change.path.startsWith('pb_migrations/') || change.previousPath?.startsWith('pb_migrations/')
  );
  const unsafeMigrationChanges = migrationChanges.filter(change => change.status !== 'A');
  if (unsafeMigrationChanges.length > 0) {
    throw new Error(
      [
        'Previously deployable PocketBase migrations must remain immutable.',
        ...unsafeMigrationChanges.map(change => `${change.status}\t${change.path}`),
        'Add a new forward migration instead of modifying, renaming, or deleting an existing file.',
      ].join('\n')
    );
  }

  return {
    addedMigrations: migrationChanges.map(change => change.path).sort(),
    schemaTouched: changes.some(
      change => change.path === schemaPath || change.previousPath === schemaPath
    ),
  };
}

const sortObjectKeys = value => {
  if (Array.isArray(value)) return value.map(sortObjectKeys);
  if (!value || typeof value !== 'object') return value;

  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map(key => [key, sortObjectKeys(value[key])])
  );
};

const withoutVolatileSchemaFields = schema =>
  schema
    .map(collection => {
      const { created: _created, updated: _updated, ...stable } = collection;
      return sortObjectKeys(stable);
    })
    .sort((left, right) => left.id.localeCompare(right.id));

export function schemasHaveSameContract(leftSource, rightSource) {
  const left = withoutVolatileSchemaFields(JSON.parse(leftSource));
  const right = withoutVolatileSchemaFields(JSON.parse(rightSource));
  return JSON.stringify(left) === JSON.stringify(right);
}

export function assertUpgradeChangeContract({ addedMigrations, schemaContractChanged }) {
  if (schemaContractChanged && addedMigrations.length === 0) {
    throw new Error('PocketBase schema contract changed without a new deployable migration.');
  }
}

const stripIndexTerminator = index => index.replace(/;\s*$/, '');

const indexName = index => index.match(/INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"]?(\w+)/i)?.[1];

export function readBaseMigrations({ baseCommit, gitFn = git }) {
  return gitFn(['ls-tree', '--name-only', baseCommit, 'pb_migrations/'])
    .split('\n')
    .filter(filePath => filePath.endsWith('.js'))
    .map(filePath => ({
      name: path.basename(filePath),
      source: gitFn(['show', `${baseCommit}:${filePath}`]),
    }));
}

// The inventory records production's exact index strings as of
// `$inventoryThroughMigration`. Any other base-schema index is kept only when
// replaying the newer base-commit migrations (`replayIndexEvidence`) leaves
// that exact definition on the same collection; otherwise the inventory is
// stale. A production index the base schema lacks is carried over unless the
// replay ran for that collection and a newer migration dropped it.
export function applyIndexInventory(schema, inventory = {}, { replayedIndexes = {} } = {}) {
  const inventoryThrough = inventory.$inventoryThroughMigration ?? '';

  return schema.map(collection => {
    const schemaIndexes = collection.indexes ?? [];
    const productionIndexes = inventory[collection.name] ?? [];
    const production = new Map(productionIndexes.map(index => [indexName(index), index]));
    const replayed = (replayedIndexes[collection.name] ?? []).map(stripIndexTerminator);
    const indexes = schemaIndexes.map(index => {
      const name = indexName(index);
      if (production.has(name)) return production.get(name);
      if (!inventoryThrough || !replayed.includes(stripIndexTerminator(index))) {
        throw new Error(
          `Production index inventory lacks ${collection.name}.${name}, and replaying the migrations after ${inventoryThrough || '$inventoryThroughMigration'} does not create it. Refresh ${indexInventoryPath} from production.`
        );
      }
      return index;
    });
    const schemaNames = new Set(schemaIndexes.map(indexName));
    const replayRan = Object.hasOwn(replayedIndexes, collection.name);
    const replayedNames = new Set(replayed.map(indexName));
    const productionOnly = productionIndexes.filter(
      index =>
        !schemaNames.has(indexName(index)) && (!replayRan || replayedNames.has(indexName(index)))
    );
    return { ...collection, indexes: [...indexes, ...productionOnly].map(stripIndexTerminator) };
  });
}

export function resolveUpgradeRunDir(runId, baseDir = runRoot) {
  if (path.isAbsolute(runId)) {
    throw new Error(`Upgrade run id must stay inside ${path.relative(rootDir, baseDir)}.`);
  }
  const safeRunId = runId.replace(/[^A-Za-z0-9._-]/g, '-');
  const runDir = path.resolve(baseDir, safeRunId);
  const relative = path.relative(baseDir, runDir);
  if (!safeRunId || relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Upgrade run id must stay inside ${path.relative(rootDir, baseDir)}.`);
  }
  if (existsSync(runDir)) throw new Error(`PocketBase upgrade run directory exists: ${runDir}`);
  return runDir;
}

const getFreePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => {
        if (!address || typeof address === 'string') {
          reject(new Error('Could not allocate a loopback port.'));
          return;
        }
        resolve(address.port);
      });
    });
  });

const waitForHttp = async (url, processHandle, label, timeoutMs) => {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (processHandle.exitCode !== null) {
      throw new Error(`${label} exited before startup with status ${processHandle.exitCode}.`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Retry until timeout so startup logs remain the primary failure evidence.
    }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error(`${label} did not become ready at ${url}.`);
};

export async function stopProcess(processHandle, { graceMs = 5_000 } = {}) {
  if (!processHandle || processHandle.exitCode !== null || processHandle.signalCode !== null) {
    return;
  }
  const exited = once(processHandle, 'exit');
  processHandle.kill('SIGTERM');
  const escalation = setTimeout(() => processHandle.kill('SIGKILL'), graceMs);
  try {
    await exited;
  } finally {
    clearTimeout(escalation);
  }
}

const requestJson = async (url, options = {}) => {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`${options.method || 'GET'} ${url} failed with ${response.status}: ${body}`);
  }
  const body = await response.text();
  return body ? JSON.parse(body) : null;
};

export async function startPocketBase({ binary, dataDir, logPrefix, timeoutMs = 20_000 }) {
  const port = await getFreePort();
  const stdout = openSync(`${logPrefix}.stdout.log`, 'a');
  const stderr = openSync(`${logPrefix}.stderr.log`, 'a');
  const processHandle = spawn(
    binary,
    ['serve', `--http=127.0.0.1:${port}`, `--dir=${path.join(dataDir, 'pb_data')}`],
    { cwd: dataDir, stdio: ['ignore', stdout, stderr] }
  );
  const url = `http://127.0.0.1:${port}`;
  try {
    await waitForHttp(`${url}/api/health`, processHandle, path.basename(logPrefix), timeoutMs);
  } catch (error) {
    await stopProcess(processHandle);
    closeSync(stdout);
    closeSync(stderr);
    throw error;
  }
  return { processHandle, stderr, stdout, url };
}

const authenticateSuperuser = async url => {
  const result = await requestJson(`${url}/api/collections/_superusers/auth-with-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity: adminEmail, password: adminPassword }),
  });
  return result.token;
};

const importSchema = async (url, token, schema) => {
  await requestJson(`${url}/api/collections/import`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ collections: schema, deleteMissing: true }),
  });
};

const seedUpgradeSentinel = (url, token) =>
  requestJson(`${url}/api/collections/users/records`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'upgrade-sentinel@example.test',
      id: sentinelUserId,
      password: 'upgrade-sentinel-password-123',
      passwordConfirm: 'upgrade-sentinel-password-123',
      username: 'upgrade-sentinel',
      verified: true,
    }),
  });

const assertUpgradeSentinel = async (url, token) => {
  const sentinel = await requestJson(`${url}/api/collections/users/records/${sentinelUserId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (sentinel.email !== 'upgrade-sentinel@example.test') {
    throw new Error('PocketBase migration did not preserve the prior-schema sentinel user.');
  }
  if (sentinel.analytics_opt_out !== false) {
    throw new Error('Upgraded accounts must default to analytics enabled.');
  }
};

const readCanonicalCollections = async (url, token) => {
  const result = await requestJson(`${url}/api/collections?perPage=500`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return withoutVolatileSchemaFields(result.items);
};

const prepareDataDir = async ({
  sourceBinary,
  dataDir,
  schema,
  logPrefix,
  seedSentinel = false,
}) => {
  mkdirSync(dataDir, { recursive: true });
  const binary = path.join(dataDir, 'pocketbase');
  copyFileSync(sourceBinary, binary);
  chmodSync(binary, 0o755);
  upsertLocalPocketBaseSuperuser({
    pocketbaseBinary: binary,
    localDir: dataDir,
    email: adminEmail,
    password: adminPassword,
  });
  const server = await startPocketBase({ binary, dataDir, logPrefix });
  try {
    const token = await authenticateSuperuser(server.url);
    await importSchema(server.url, token, schema);
    if (seedSentinel) await seedUpgradeSentinel(server.url, token);
  } finally {
    await stopProcess(server.processHandle);
    closeSync(server.stdout);
    closeSync(server.stderr);
  }
  return binary;
};

const readIndexSql = dataDir => {
  const db = new DatabaseSync(path.join(dataDir, 'pb_data', 'data.db'), { readOnly: true });
  try {
    return new Map(
      db
        .prepare("SELECT tbl_name, name, sql FROM sqlite_master WHERE type = 'index'")
        .all()
        .map(row => [`${row.tbl_name}.${row.name}`, row.sql])
    );
  } finally {
    db.close();
  }
};

const readCollectionIndexes = dataDir => {
  const db = new DatabaseSync(path.join(dataDir, 'pb_data', 'data.db'), { readOnly: true });
  try {
    return db
      .prepare('SELECT name, indexes FROM _collections')
      .all()
      .map(row => [row.name, JSON.parse(row.indexes || '[]')]);
  } finally {
    db.close();
  }
};

// Rebuilds production at `$inventoryThroughMigration` (inventoried collections
// with exactly their inventoried indexes), runs every newer base migration with
// `migrate up`, and returns, per collection, the indexes whose metadata and
// SQLite definition then exist. PocketBase rewrites index SQL canonically, so
// the expected SQLite definition comes from importing the base schema as is.
// Indexes the base schema lacks have no reference and are returned whenever
// they survive, so production-only indexes a newer migration drops are absent.
export async function replayIndexEvidence({ schema, inventory, migrations, binary, workDir }) {
  const inventoryThrough = inventory.$inventoryThroughMigration;
  const namesDiffer = (left, right) =>
    left.some(index => !right.some(other => indexName(other) === indexName(index)));
  const indexesDiffer = schema.some(collection => {
    const schemaIndexes = collection.indexes ?? [];
    const productionIndexes = inventory[collection.name] ?? [];
    return (
      namesDiffer(schemaIndexes, productionIndexes) || namesDiffer(productionIndexes, schemaIndexes)
    );
  });
  const newer = migrations.filter(
    migration => inventoryThrough && migration.name > inventoryThrough
  );
  if (!indexesDiffer || newer.length === 0) return {};

  const migrationDir = path.join(workDir, 'migrations');
  const dataDir = path.join(workDir, 'data');
  const referenceDir = path.join(workDir, 'reference');
  try {
    await prepareDataDir({
      sourceBinary: binary,
      dataDir: referenceDir,
      schema: schema.map(collection => ({
        ...collection,
        indexes: (collection.indexes ?? []).map(stripIndexTerminator),
      })),
      logPrefix: path.join(workDir, 'reference-import'),
    });
    const referenceSql = readIndexSql(referenceDir);

    mkdirSync(migrationDir, { recursive: true });
    for (const migration of newer) {
      writeFileSync(path.join(migrationDir, migration.name), migration.source);
    }
    const replayBinary = await prepareDataDir({
      sourceBinary: binary,
      dataDir,
      schema: schema
        .filter(collection => Object.hasOwn(inventory, collection.name))
        .map(collection => ({
          ...collection,
          indexes: inventory[collection.name].map(stripIndexTerminator),
        })),
      logPrefix: path.join(workDir, 'boundary-import'),
    });
    const result = spawnSync(
      replayBinary,
      ['migrate', 'up', '--dir', path.join(dataDir, 'pb_data'), '--migrationsDir', migrationDir],
      { cwd: dataDir, encoding: 'utf8' }
    );
    const logPath = path.join(workDir, 'migrate-up.log');
    writeFileSync(logPath, `${result.stdout || ''}\n${result.stderr || ''}`);
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(
        `Replaying base migrations after ${inventoryThrough} on the inventoried schema failed, so unreleased indexes cannot be proven. See ${logPath}, or refresh ${indexInventoryPath} from production.`
      );
    }

    const replayedSql = readIndexSql(dataDir);
    return Object.fromEntries(
      readCollectionIndexes(dataDir).map(([name, indexes]) => [
        name,
        indexes.filter(index => {
          const key = `${name}.${indexName(index)}`;
          return (
            replayedSql.has(key) &&
            (!referenceSql.has(key) || replayedSql.get(key) === referenceSql.get(key))
          );
        }),
      ])
    );
  } finally {
    for (const directory of [migrationDir, dataDir, referenceDir]) {
      rmSync(directory, { recursive: true, force: true });
    }
  }
}

// Production can run a migration before it reaches the base branch, which is
// when the inventory boundary is itself one of the added migrations. That
// migration is already deployed, so it builds the previous schema instead of
// being tested as an upgrade.
// ponytail: only the boundary file counts as deployed; record a list in the
// inventory if production ever runs several migrations ahead of the base.
export function splitDeployedMigrations(addedMigrations, inventory) {
  const deployed = addedMigrations.filter(
    migration => path.basename(migration) === inventory.$inventoryThroughMigration
  );
  return {
    deployed,
    pending: addedMigrations.filter(migration => !deployed.includes(migration)),
  };
}

export async function applyDeployedMigrations({ schema, migrations, binary, workDir }) {
  if (migrations.length === 0) return schema;

  const migrationDir = path.join(workDir, 'migrations');
  const dataDir = path.join(workDir, 'data');
  try {
    const deployedBinary = await prepareDataDir({
      sourceBinary: binary,
      dataDir,
      schema: schema.map(collection => ({
        ...collection,
        indexes: (collection.indexes ?? []).map(stripIndexTerminator),
      })),
      logPrefix: path.join(workDir, 'base-import'),
    });
    mkdirSync(migrationDir, { recursive: true });
    for (const migration of migrations) {
      writeFileSync(path.join(migrationDir, migration.name), migration.source);
    }
    const result = spawnSync(
      deployedBinary,
      ['migrate', 'up', '--dir', path.join(dataDir, 'pb_data'), '--migrationsDir', migrationDir],
      { cwd: dataDir, encoding: 'utf8' }
    );
    const logPath = path.join(workDir, 'migrate-up.log');
    writeFileSync(logPath, `${result.stdout || ''}\n${result.stderr || ''}`);
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(
        `Applying the already deployed migrations to the base schema failed. See ${logPath}.`
      );
    }
    return await inspectDataDir({
      binary: deployedBinary,
      dataDir,
      logPrefix: path.join(workDir, 'deployed-inspect'),
    });
  } finally {
    for (const directory of [migrationDir, dataDir]) {
      rmSync(directory, { recursive: true, force: true });
    }
  }
}

const inspectDataDir = async ({ binary, dataDir, logPrefix, expectSentinel = false }) => {
  const server = await startPocketBase({ binary, dataDir, logPrefix });
  try {
    const token = await authenticateSuperuser(server.url);
    if (expectSentinel) await assertUpgradeSentinel(server.url, token);
    return await readCanonicalCollections(server.url, token);
  } finally {
    await stopProcess(server.processHandle);
    closeSync(server.stdout);
    closeSync(server.stderr);
  }
};

export async function upgradeDataDir({
  baselineBinary,
  currentBinary,
  dataDir,
  schema,
  migrationDir,
  logsDir,
}) {
  await prepareDataDir({
    sourceBinary: baselineBinary,
    dataDir,
    schema,
    logPrefix: path.join(logsDir, 'base-import'),
    seedSentinel: true,
  });

  // Run the current binary from its own path. macOS can kill an executable whose
  // file was overwritten after it ran, leaving a null status and an empty log.
  const migrationResult = spawnSync(
    currentBinary,
    ['migrate', 'up', '--dir', path.join(dataDir, 'pb_data'), '--migrationsDir', migrationDir],
    { cwd: dataDir, encoding: 'utf8' }
  );
  writeFileSync(
    path.join(logsDir, 'migrate-up.log'),
    `${migrationResult.stdout || ''}\n${migrationResult.stderr || ''}`
  );
  if (migrationResult.error) throw migrationResult.error;
  if (migrationResult.status !== 0) {
    throw new Error(
      `PocketBase migration upgrade failed with status ${migrationResult.status}. See ${path.join(logsDir, 'migrate-up.log')}.`
    );
  }
}

export async function validatePocketBaseUpgrade(argv = process.argv.slice(2)) {
  const baseRef = resolveBaseRef(argv);
  const baseCommit = git(['rev-parse', '--verify', `${baseRef}^{commit}`]).trim();
  const changes = collectUpgradeChanges({ baseCommit });
  const { addedMigrations } = classifyUpgradeChanges(changes);
  if (isBootstrapBaseline(baseCommit)) {
    console.log(
      'Empty public root has no prior deployed schema. Fresh installation and protected-file baseline checks are required separately.'
    );
    return { addedMigrations, skipped: true, bootstrap: true };
  }
  const baseSchemaSource = git(['show', `${baseCommit}:${schemaPath}`]);
  const headSchemaSource = readFileSync(path.join(rootDir, schemaPath), 'utf8');
  const schemaContractChanged = !schemasHaveSameContract(baseSchemaSource, headSchemaSource);

  assertUpgradeChangeContract({ addedMigrations, schemaContractChanged });
  if (addedMigrations.length === 0) {
    console.log(
      `PocketBase upgrade validation: no contract or migration changes since ${baseCommit}.`
    );
    return { addedMigrations, skipped: true };
  }

  const runId = getArgValue(argv, '--run-id') || `upgrade-${Date.now()}`;
  const runDir = resolveUpgradeRunDir(runId);
  const logsDir = path.join(runDir, 'logs');
  const migrationDir = path.join(runDir, 'migrations');
  const upgradedDataDir = path.join(runDir, 'upgraded');
  const expectedDataDir = path.join(runDir, 'expected');
  mkdirSync(logsDir, { recursive: true });
  mkdirSync(migrationDir, { recursive: true });

  const cachedCurrentBinary = await installPocketBase({
    destination: path.join(rootDir, '.tmp', 'pocketbase-cache', POCKETBASE_VERSION, 'pocketbase'),
  });
  const cachedBaselineBinary = await installPocketBase({
    version: POCKETBASE_BASELINE_VERSION,
    destination: path.join(
      rootDir,
      '.tmp',
      'pocketbase-cache',
      POCKETBASE_BASELINE_VERSION,
      'pocketbase'
    ),
  });

  const inventory = existsSync(path.join(rootDir, indexInventoryPath))
    ? JSON.parse(readFileSync(path.join(rootDir, indexInventoryPath), 'utf8'))
    : {};
  const { deployed, pending } = splitDeployedMigrations(addedMigrations, inventory);

  for (const migration of addedMigrations) {
    if (!existsSync(path.join(rootDir, migration))) {
      throw new Error(`Added migration is missing from the worktree: ${migration}`);
    }
  }
  for (const migration of pending) {
    copyFileSync(path.join(rootDir, migration), path.join(migrationDir, path.basename(migration)));
  }
  // PocketBase 0.40.4 rejects legacy `;\n` index metadata on import. Seed the
  // previous schema with the 0.40.1 baseline after applying the production
  // index inventory (semicolon-stripped) so the upgrade matches deployed
  // metadata without asking 0.40.4 to ingest invalid CREATE INDEX strings.
  // Only base-commit migrations can explain indexes that production lacks.
  const baseSchema = await applyDeployedMigrations({
    schema: JSON.parse(baseSchemaSource),
    migrations: deployed.map(migration => ({
      name: path.basename(migration),
      source: readFileSync(path.join(rootDir, migration), 'utf8'),
    })),
    binary: cachedBaselineBinary,
    workDir: path.join(runDir, 'deployed'),
  });
  const replayedIndexes = await replayIndexEvidence({
    schema: baseSchema,
    inventory,
    migrations: readBaseMigrations({ baseCommit }),
    binary: cachedBaselineBinary,
    workDir: path.join(runDir, 'index-evidence'),
  });
  const previousSchema = applyIndexInventory(baseSchema, inventory, { replayedIndexes });

  await upgradeDataDir({
    baselineBinary: cachedBaselineBinary,
    currentBinary: cachedCurrentBinary,
    dataDir: upgradedDataDir,
    schema: previousSchema,
    migrationDir,
    logsDir,
  });

  const expectedBinary = await prepareDataDir({
    sourceBinary: cachedCurrentBinary,
    dataDir: expectedDataDir,
    schema: JSON.parse(headSchemaSource),
    logPrefix: path.join(logsDir, 'head-import'),
  });

  const [upgraded, expected] = await Promise.all([
    inspectDataDir({
      binary: cachedCurrentBinary,
      dataDir: upgradedDataDir,
      expectSentinel: true,
      logPrefix: path.join(logsDir, 'upgraded-inspect'),
    }),
    inspectDataDir({
      binary: expectedBinary,
      dataDir: expectedDataDir,
      logPrefix: path.join(logsDir, 'expected-inspect'),
    }),
  ]);

  if (JSON.stringify(upgraded) !== JSON.stringify(expected)) {
    const diffPath = path.join(runDir, 'schema-comparison.json');
    writeFileSync(diffPath, `${JSON.stringify({ upgraded, expected }, null, 2)}\n`);
    throw new Error(`Upgraded schema does not match the HEAD contract. See ${diffPath}.`);
  }

  console.log(
    `Validated ${pending.length} PocketBase migration(s) from ${baseCommit}${deployed.length ? ` after ${deployed.length} already deployed` : ''}; logs: ${logsDir}`
  );
  return { addedMigrations, logsDir, skipped: false };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  validatePocketBaseUpgrade().catch(error => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
