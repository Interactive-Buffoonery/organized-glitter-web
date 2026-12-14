#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { installPocketBase, POCKETBASE_VERSION } from './install-pocketbase.mjs';
import { upsertLocalPocketBaseSuperuser } from './upsert-local-pocketbase-superuser.mjs';

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const runRoot = path.join(rootDir, '.tmp', 'pocketbase-release-qa');
export const pocketBaseCachePath = path.join(
  rootDir,
  '.tmp',
  'pocketbase-cache',
  POCKETBASE_VERSION,
  'pocketbase'
);
const defaultTestEmail = 'sarah-local@example.test';
const defaultTestPassword = 'local-test-password-123';
const adminEmail = 'admin@localhost.test';
const randomizerFixtureCount = 8;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export const createQaSuperuserCredentials = () => ({
  email: adminEmail,
  password: randomBytes(32).toString('base64url'),
});

export const redactQaCredentials = (output, env) => {
  let redacted = String(output);
  for (const value of [env.LOCAL_POCKETBASE_ADMIN_PASSWORD, env.LOCAL_POCKETBASE_ADMIN_EMAIL]) {
    if (value) redacted = redacted.replaceAll(value, '[redacted]');
  }
  return redacted;
};

export const withoutQaSuperuser = env => {
  const environment = { ...env };
  delete environment.LOCAL_POCKETBASE_ADMIN_EMAIL;
  delete environment.LOCAL_POCKETBASE_ADMIN_PASSWORD;
  delete environment.E2E_DELETION_ADMIN_EMAIL;
  delete environment.E2E_DELETION_ADMIN_PASSWORD;
  return environment;
};

export const qaEnvironment = env => {
  const environment = { ...env };
  delete environment.E2E_DELETION_ADMIN_EMAIL;
  delete environment.E2E_DELETION_ADMIN_PASSWORD;
  return {
    ...environment,
    POSTHOG_CLI_TOKEN: '',
    POSTHOG_CLI_API_KEY: '',
    RESEND_API_KEY: '',
  };
};

export const deletionPlaywrightEnvironment = env => {
  if (!env.LOCAL_POCKETBASE_ADMIN_EMAIL || !env.LOCAL_POCKETBASE_ADMIN_PASSWORD) {
    throw new Error('Playwright requires the disposable local backend superuser.');
  }
  return {
    ...env,
    E2E_DELETION_ADMIN_EMAIL: env.LOCAL_POCKETBASE_ADMIN_EMAIL,
    E2E_DELETION_ADMIN_PASSWORD: env.LOCAL_POCKETBASE_ADMIN_PASSWORD,
  };
};

export const assertPortAvailable = port =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', () =>
      reject(new Error(`QA port ${port} is already in use or unavailable.`))
    );
    server.listen(port, '127.0.0.1', () => server.close(resolve));
  });

export const isLocalUrl = value => {
  try {
    const url = new URL(value);
    return ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  } catch {
    return false;
  }
};

const assertLocalUrl = (value, name) => {
  if (!isLocalUrl(value)) {
    throw new Error(`${name} must be localhost or 127.0.0.1. Received: ${value}`);
  }
};

const getFreePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => {
        if (!address || typeof address === 'string') {
          reject(new Error('Could not allocate a localhost port.'));
          return;
        }
        resolve(address.port);
      });
    });
  });

export async function waitForHttp(
  url,
  label,
  { processHandle, timeoutMs = 30_000, fetchFn = fetch } = {}
) {
  const startedAt = Date.now();
  let lastError = null;

  while (Date.now() - startedAt < timeoutMs) {
    if (processHandle && (processHandle.exitCode !== null || processHandle.signalCode)) {
      throw new Error(
        `${label} exited before becoming ready with status ${processHandle.exitCode}.`
      );
    }

    try {
      const response = await fetchFn(url, {
        signal: AbortSignal.timeout(
          Math.max(1, Math.min(1000, timeoutMs - (Date.now() - startedAt)))
        ),
      });
      if (response.ok) return;
      lastError = new Error(`${label} returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await sleep(250);
  }

  throw new Error(`${label} did not become ready at ${url}: ${lastError?.message || 'timeout'}`);
}

const requestJson = async (url, options = {}) => {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`${options.method || 'GET'} ${url} failed with ${response.status}: ${body}`);
  }
  return response.json();
};

const authenticate = ({ pbUrl, email, password }) =>
  requestJson(`${pbUrl}/api/collections/users/auth-with-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity: email, password }),
  });

const getFixture = async ({ pbUrl, token, collection, id }) => {
  const response = await fetch(`${pbUrl}/api/collections/${collection}/records/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`Fixture lookup for ${collection}/${id} failed with HTTP ${response.status}.`);
  }
  return response.json();
};

export function parseRandomizerFixtureIds(output) {
  const match = output.match(/^E2E_RANDOMIZER_PROJECT_IDS=([^\r\n]+)$/m);
  if (!match) throw new Error('Randomizer fixture seed did not report project ids.');
  const ids = match[1]
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);
  if (
    ids.length !== randomizerFixtureCount ||
    new Set(ids).size !== randomizerFixtureCount ||
    ids.some(id => !/^[A-Za-z0-9]{15}$/.test(id))
  ) {
    throw new Error(
      `Randomizer fixture seed expected ${randomizerFixtureCount} unique project ids.`
    );
  }
  return ids;
}

export async function resolveQaFixtures({
  pbUrl,
  email,
  password,
  randomizerProjectIds = [],
  prefix = 'local',
}) {
  const auth = await authenticate({ pbUrl, email, password });
  if (auth.record?.id !== `${prefix}user000001`) throw new Error('Unexpected seeded QA account.');
  const required = [
    ['projects', `${prefix}project003`],
    ['coloring_books', `${prefix}cbook00001`],
    ['coloring_mediums', `${prefix}medium0001`],
  ];

  for (const [collection, id] of required) {
    if (!(await getFixture({ pbUrl, token: auth.token, collection, id }))) {
      throw new Error(`PocketBase bootstrap did not create required fixture ${collection}/${id}.`);
    }
  }

  for (const id of randomizerProjectIds) {
    const project = await getFixture({
      pbUrl,
      token: auth.token,
      collection: 'projects',
      id,
    });
    if (!project) throw new Error(`PocketBase is missing required randomizer fixture ${id}.`);
    if (project.status !== 'progress') {
      throw new Error(`PocketBase randomizer fixture ${id} is not in progress.`);
    }
  }

  const params = new URLSearchParams({
    page: '1',
    perPage: '1',
    filter: `book = "${prefix}cbook00001" && page_number = 1`,
  });
  const pages = await requestJson(`${pbUrl}/api/collections/coloring_pages/records?${params}`, {
    headers: { Authorization: `Bearer ${auth.token}` },
  });
  const coloringPageId = pages.items?.[0]?.id;
  if (!coloringPageId) {
    throw new Error('PocketBase bootstrap did not create the required coloring page fixture.');
  }

  return {
    coloringBookId: `${prefix}cbook00001`,
    coloringMediumId: `${prefix}medium0001`,
    coloringPageId,
    projectId: `${prefix}project003`,
    randomizerProjectIds,
  };
}

export function parseArgs(argv) {
  const harness = {
    fixedPorts: false,
    runId: new Date().toISOString().replace(/[:.]/g, '-'),
    suite: 'legacy',
  };
  const playwrightArgs = [];

  for (const arg of argv) {
    if (arg === '--') continue;
    if (arg.startsWith('--run-id=')) {
      harness.runId = arg.slice('--run-id='.length).replace(/[^A-Za-z0-9._-]/g, '-');
      continue;
    }
    if (arg === '--fixed-ports') {
      harness.fixedPorts = true;
      continue;
    }
    if (arg === '--skip-build') {
      throw new Error('--skip-build is not supported without a matching build receipt.');
    }
    if (arg.startsWith('--smoke-group=')) {
      harness.smokeGroup = arg.slice('--smoke-group='.length);
      continue;
    }
    if (arg.startsWith('--suite=')) {
      harness.suite = arg.slice('--suite='.length);
      continue;
    }
    playwrightArgs.push(arg);
  }

  if (!['legacy', 'smoke', 'full'].includes(harness.suite)) {
    throw new Error(`Unknown QA suite: ${harness.suite}. Expected legacy, smoke, or full.`);
  }

  if (
    harness.smokeGroup !== undefined &&
    (harness.suite !== 'smoke' || !Object.hasOwn(smokeGroups, harness.smokeGroup))
  ) {
    throw new Error('Select chromium or webkit only for the smoke suite.');
  }
  if (harness.suite === 'smoke' && playwrightArgs.length > 0) {
    throw new Error('The smoke suite inventory is fixed; remove positional Playwright filters.');
  }
  return {
    harness,
    configPath: harness.suite === 'legacy' ? 'playwright.config.ts' : 'playwright.ci.config.ts',
    playwrightArgs:
      playwrightArgs.length > 0
        ? playwrightArgs
        : harness.suite !== 'legacy'
          ? []
          : ['--project=public', '--project=authenticated'],
  };
}

const resolveRunDir = runId => {
  const runDir = path.resolve(runRoot, runId);
  const relativeRunDir = path.relative(runRoot, runDir);

  if (relativeRunDir === '' || relativeRunDir.startsWith('..') || path.isAbsolute(relativeRunDir)) {
    throw new Error(`Run id must stay inside ${path.relative(rootDir, runRoot)}.`);
  }
  if (existsSync(runDir)) {
    throw new Error(`QA run directory already exists: ${runDir}`);
  }
  return runDir;
};

const copyHooks = pbDir => {
  const sourceHooksDir = path.join(rootDir, 'pb_hooks');
  const targetHooksDir = path.join(pbDir, 'pb_hooks');
  mkdirSync(targetHooksDir, { recursive: true });
  if (!existsSync(sourceHooksDir)) return 0;

  const hookFiles = readdirSync(sourceHooksDir).filter(file => file.endsWith('.js'));
  for (const file of hookFiles) {
    copyFileSync(path.join(sourceHooksDir, file), path.join(targetHooksDir, file));
  }
  return hookFiles.length;
};

const preparePocketBaseBinary = async pbDir => {
  const source = await installPocketBase({ destination: pocketBaseCachePath });
  const target = path.join(pbDir, 'pocketbase');
  copyFileSync(source, target);
  chmodSync(target, 0o755);
  return target;
};

export const runSync = (
  { command, args, env, logPath, label },
  { spawnCommand = spawnSync, writeFile = writeFileSync } = {}
) => {
  const result = spawnCommand(command, args, { cwd: rootDir, env, encoding: 'utf8' });
  writeFile(
    logPath,
    redactQaCredentials(
      [`$ ${[command, ...args].join(' ')}`, '', result.stdout || '', result.stderr || ''].join(
        '\n'
      ),
      env
    )
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${label} failed with status ${result.status}. See ${logPath}`);
  }
  return result;
};

const writeRedactedLines = (stream, write, env) => {
  let pending = '';
  let flushed = false;
  stream.setEncoding('utf8');
  stream.on('data', chunk => {
    pending += chunk;
    while (true) {
      const boundary = pending.search(/[\r\n]/);
      if (boundary < 0) break;
      write(redactQaCredentials(pending.slice(0, boundary + 1), env));
      pending = pending.slice(boundary + 1);
    }
  });
  const flush = () => {
    if (flushed) return;
    flushed = true;
    if (pending) write(redactQaCredentials(pending, env));
  };
  stream.on('end', flush);
  return flush;
};

export const runPlaywright = (
  command,
  args,
  env,
  {
    spawnCommand = spawn,
    stdoutWrite = chunk => process.stdout.write(chunk),
    stderrWrite = chunk => process.stderr.write(chunk),
  } = {}
) =>
  new Promise((resolve, reject) => {
    const child = spawnCommand(command, args, {
      cwd: rootDir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const flushStdout = writeRedactedLines(child.stdout, stdoutWrite, env);
    const flushStderr = writeRedactedLines(child.stderr, stderrWrite, env);
    child.once('error', reject);
    child.once('close', (status, signal) => {
      flushStdout();
      flushStderr();
      resolve({ status: status ?? 1, signal });
    });
  });

export const smokeGroups = {
  chromium: ['public-chromium-smoke', 'authenticated-chromium-smoke'],
  webkit: ['public-webkit-smoke', 'mobile-webkit-smoke'],
};

export function smokeEnvironment(group, env, webkitFixtures) {
  return {
    ...env,
    ...(group === 'webkit'
      ? {
          E2E_TEST_EMAIL: 'webkit-local@example.test',
          LOCAL_POCKETBASE_TEST_USER_EMAIL: 'webkit-local@example.test',
          E2E_STORAGE_STATE: path.join(path.dirname(env.E2E_STORAGE_STATE), 'webkit.json'),
          E2E_FIXTURE_PROJECT_ID: webkitFixtures.projectId,
          E2E_COLORING_BOOK_ID: webkitFixtures.coloringBookId,
          E2E_COLORING_MEDIUM_ID: webkitFixtures.coloringMediumId,
          E2E_COLORING_PAGE_ID: webkitFixtures.coloringPageId,
        }
      : {}),
    PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(
      path.dirname(env.PLAYWRIGHT_JSON_OUTPUT_FILE),
      `${group}.json`
    ),
    PLAYWRIGHT_OUTPUT_DIR: path.join(env.PLAYWRIGHT_OUTPUT_DIR, group),
  };
}

export function combineSmokeReports(reports) {
  const stats = { expected: 0, skipped: 0, unexpected: 0, flaky: 0 };
  for (const report of reports) {
    for (const key of Object.keys(stats)) {
      const count = report.stats[key];
      if (!Number.isSafeInteger(count) || count < 0)
        throw new Error('Invalid browser result count.');
      stats[key] += count;
    }
  }
  return {
    runStatus: reports.every(report => report.runStatus === 'passed') ? 'passed' : 'failed',
    suites: reports.flatMap(report => report.suites),
    errors: reports.flatMap(report => report.errors),
    stats,
  };
}

const projectArgs = group => smokeGroups[group].map(name => `--project=${name}`);

async function runSmokeGroups(command, args, env, webkitFixtures, selectedGroup) {
  const groupsToRun = selectedGroup ? [selectedGroup] : Object.keys(smokeGroups);
  const runs = groupsToRun.map(async group => {
    const worker = smokeEnvironment(group, env, webkitFixtures);
    const result = await runPlaywright(command, [...args, ...projectArgs(group)], worker);
    return {
      ...result,
      report: JSON.parse(readFileSync(worker.PLAYWRIGHT_JSON_OUTPUT_FILE, 'utf8')),
    };
  });
  const results = await Promise.allSettled(runs);
  const groups = results.map(result => {
    if (result.status === 'rejected') throw result.reason;
    return result.value;
  });
  const report = combineSmokeReports(groups.map(group => group.report));
  writeFileSync(env.PLAYWRIGHT_JSON_OUTPUT_FILE, JSON.stringify(report), { mode: 0o600 });
  return { status: groups.find(group => group.status !== 0)?.status ?? 0 };
}

export function seedRandomizerFixturesForSuite({ suite, env, logsDir, runCommand = runSync }) {
  if (suite !== 'full') return [];
  const result = runCommand({
    command: process.execPath,
    args: ['scripts/seed-e2e-randomizer-fixture.mjs'],
    env,
    logPath: path.join(logsDir, 'randomizer-fixture-seed.log'),
    label: 'Randomizer fixture seed',
  });
  return parseRandomizerFixtureIds(result.stdout);
}

export function parseListedTestCount(output) {
  const match = output.match(/Total:\s+(\d+)\s+tests?/);
  if (!match) throw new Error('Playwright did not report a test count during inventory preflight.');
  const count = Number(match[1]);
  if (count < 1) throw new Error('Playwright inventory preflight found no tests.');
  return count;
}

const inventoryFile = 'scripts/managed-browser-inventory.json';
const expectedTestIds = JSON.parse(readFileSync(path.join(rootDir, inventoryFile), 'utf8'));
const inventoryFor = ids => ({
  ids,
  files: new Set(ids.map(id => id.split(' › ')[1])).size,
  tests: ids.length,
});
function smokeInventory(group, setup) {
  const projects = [setup, ...smokeGroups[group]];
  return inventoryFor(
    expectedTestIds.filter(id => projects.some(name => id.startsWith(`[${name}]`)))
  );
}

// playwright.ci.config.ts renames the smoke projects for the full suite.
const fullProject = name =>
  name === 'mobile-webkit-smoke' ? 'authenticated-webkit-full' : name.replace(/-smoke$/, '-full');
const managedInventory = {
  smoke: inventoryFor(expectedTestIds),
  chromium: smokeInventory('chromium', 'setup'),
  webkit: smokeInventory('webkit', 'setup-webkit'),
  full: inventoryFor(
    expectedTestIds
      .filter(id => !id.startsWith('[setup-webkit]'))
      .map(id => id.replace(/^\[([^\]]+)\]/, (_, name) => `[${fullProject(name)}]`))
  ),
};

const testId = (project, file, title) => `[${project}] › ${file} › ${title}`;

/** Names the tests that differ so the inventory can be fixed without a full rerun. */
export function assertManagedTestIds(actualIds, suite, source) {
  const expected = managedInventory[suite];
  if (!expected) throw new Error(`Managed inventory is unavailable for ${suite}.`);
  const actual = new Set(actualIds);
  const wanted = new Set(expected.ids);
  const added = [...actual].filter(id => !wanted.has(id));
  const missing = [...wanted].filter(id => !actual.has(id));
  if (added.length === 0 && missing.length === 0 && actualIds.length === expected.tests) return;
  throw new Error(
    [
      `${source} found ${actualIds.length} tests; the ${suite} inventory expects ${expected.tests}.`,
      ...added.map(id => `  added: ${id}`),
      ...missing.map(id => `  missing: ${id}`),
      `Update ${inventoryFile} if the change is intended, then confirm with ` +
        '`node scripts/check-browser-discovery.mjs` (no browsers or backend needed).',
    ].join('\n')
  );
}

export function parseListedInventory(output, suite) {
  const match = output.match(/Total:\s+(\d+)\s+tests?\s+in\s+(\d+)\s+files?/);
  if (!match) throw new Error('Playwright did not report a complete managed test inventory.');
  const ids = [...output.matchAll(/^\s*\[([^\]]+)\] › (.+?):\d+:\d+ › (.+)$/gm)].map(
    ([, project, file, title]) => testId(project, file, title)
  );
  if (ids.length !== Number(match[1])) {
    throw new Error(`Playwright listed ${ids.length} test lines but reported ${match[1]} tests.`);
  }
  assertManagedTestIds(ids, suite, 'Playwright discovery');
  return { tests: ids.length, files: Number(match[2]) };
}

const collectReportTests = (suites, parents = [], inheritedFile = '') => {
  const collected = [];
  for (const suite of suites) {
    const suiteIsFile = /\.spec\.[cm]?[jt]sx?$/.test(suite.title);
    const file = suite.file || (suiteIsFile ? suite.title : inheritedFile);
    const nextParents = suiteIsFile ? parents : [...parents, suite.title];
    for (const spec of suite.specs || []) {
      for (const test of spec.tests || []) {
        collected.push({
          ...test,
          file: spec.file || file,
          title: [...nextParents, spec.title].filter(Boolean).join(' › '),
          // The safe QA reporter writes the full describe path into each spec title.
          specTitle: spec.title,
        });
      }
    }
    collected.push(...collectReportTests(suite.suites || [], nextParents, file));
  }
  return collected;
};

export function validateManagedPlaywrightReport(report, suite) {
  const expected = managedInventory[suite];
  if (!expected || !report || !Array.isArray(report.suites) || !report.stats) {
    throw new Error('Playwright structured report is missing or malformed.');
  }
  if (report.runStatus !== 'passed') throw new Error('Playwright run did not pass.');
  const tests = collectReportTests(report.suites);
  if (tests.length === 0) throw new Error('Playwright structured report contained no tests.');
  const testDir = path.join(rootDir, 'e2e');
  assertManagedTestIds(
    tests.map(test =>
      testId(
        test.projectName,
        path.relative(testDir, path.resolve(testDir, test.file)),
        test.specTitle
      )
    ),
    suite,
    'Playwright structured report'
  );
  if (Array.isArray(report.errors) && report.errors.length > 0) {
    throw new Error('Playwright structured report contained run errors.');
  }

  let passed = 0;
  for (const test of tests) {
    if (test.status === 'skipped') {
      throw new Error(`Playwright reported an unexpected skip: ${test.title}.`);
    }
    const finalResult = test.results?.at(-1);
    if (
      test.status !== 'expected' ||
      test.expectedStatus !== 'passed' ||
      !finalResult ||
      finalResult.status !== 'passed'
    ) {
      throw new Error(`Playwright reported a non-passing managed test: ${test.title}.`);
    }
    passed += 1;
  }

  const stats = report.stats;
  if (
    stats.expected !== passed ||
    stats.skipped !== 0 ||
    stats.unexpected !== 0 ||
    stats.flaky !== 0 ||
    passed !== expected.tests
  ) {
    throw new Error('Playwright structured report totals do not reconcile.');
  }
  return { expected: passed, skipped: 0, total: tests.length };
}

const stopProcess = async processHandle => {
  if (!processHandle || processHandle.exitCode !== null || processHandle.killed) return;
  processHandle.kill('SIGTERM');
  await new Promise(resolve => {
    const timeout = setTimeout(resolve, 5_000);
    processHandle.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });
  });
};

export const writeReport = ({
  appUrl,
  env,
  error,
  listedTestCount,
  logsDir,
  pbUrl,
  playwrightArgs,
  results,
  reportPath,
  runDir,
  status,
  suite,
  writeFile = writeFileSync,
}) => {
  const commandArgs = [suite === 'legacy' ? '' : `--suite=${suite}`, ...playwrightArgs].filter(
    Boolean
  );
  const content = [
    '# Local PocketBase Release QA Report',
    '',
    `Status: ${status}`,
    `Suite: ${suite}`,
    `Discovered tests: ${listedTestCount ?? 'not reached'}`,
    `Passed tests: ${results?.expected ?? 'not reached'}`,
    `Skipped tests: ${results?.skipped ?? 'not reached'}`,
    `Run directory: ${runDir}`,
    `App URL: ${appUrl}`,
    `PocketBase URL: ${pbUrl}`,
    ...(error ? [`Failure: ${error}`] : []),
    '',
    'Command:',
    '',
    '```bash',
    `pnpm qa:release:local -- ${commandArgs.join(' ')}`.trimEnd(),
    '```',
    '',
    'Artifacts:',
    '',
    `- Safe structured results: ${path.join(runDir, 'artifacts', 'playwright-results.json')}`,
    '- Per-test output and rich HTML results are not retained.',
    `- Logs: ${logsDir}`,
    '',
    'Cleanup:',
    '',
    '- PocketBase and local build server processes stopped by the harness.',
    '- Isolated PocketBase data remains in the run directory for inspection.',
    '',
  ].join('\n');
  writeFile(reportPath, redactQaCredentials(content, env));
};

export async function runLocalReleaseQa(argv = process.argv.slice(2)) {
  const { configPath, harness, playwrightArgs } = parseArgs(argv);
  const captureExamples =
    harness.suite === 'legacy' &&
    playwrightArgs.some(arg =>
      ['--project=examples-desktop', '--project=examples-mobile'].includes(arg)
    );
  const runDir = resolveRunDir(harness.runId);
  const pbPort = harness.fixedPorts ? 8090 : await getFreePort();
  const appPort = harness.fixedPorts ? 3000 : await getFreePort();
  await assertPortAvailable(pbPort);
  await assertPortAvailable(appPort);
  const pbUrl = `http://127.0.0.1:${pbPort}`;
  const appUrl = `http://127.0.0.1:${appPort}`;
  assertLocalUrl(pbUrl, 'PocketBase URL');
  assertLocalUrl(appUrl, 'App URL');

  const pbDir = path.join(runDir, 'pocketbase');
  const logsDir = path.join(runDir, 'logs');
  const artifactsDir = path.join(runDir, 'artifacts');
  const reportPath = path.join(runDir, 'release-qa-report.md');
  mkdirSync(pbDir, { recursive: true });
  mkdirSync(logsDir, { recursive: true });
  mkdirSync(artifactsDir, { recursive: true });
  mkdirSync(path.join(runDir, 'auth'), { recursive: true });

  const qaSuperuser = createQaSuperuserCredentials();
  const env = {
    ...qaEnvironment(process.env),
    APP_TEST_ENV: 'test',
    E2E_APP_URL: appUrl,
    E2E_FIXTURE_PROJECT_ID: 'localproject003',
    E2E_QA_SUITE: harness.suite,
    E2E_CAPTURE_EXAMPLES: captureExamples ? '1' : '0',
    E2E_STORAGE_STATE: path.join(runDir, 'auth', 'user.json'),
    E2E_TEST_EMAIL: defaultTestEmail,
    E2E_TEST_PASSWORD: defaultTestPassword,
    LOCAL_POCKETBASE_ADMIN_EMAIL: qaSuperuser.email,
    LOCAL_POCKETBASE_ADMIN_PASSWORD: qaSuperuser.password,
    LOCAL_POCKETBASE_ALLOWED_ORIGINS: appUrl,
    LOCAL_POCKETBASE_DIR: pbDir,
    LOCAL_POCKETBASE_TEST_USER_EMAIL: defaultTestEmail,
    LOCAL_POCKETBASE_TEST_USER_PASSWORD: defaultTestPassword,
    LOCAL_POCKETBASE_URL: pbUrl,
    PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(artifactsDir, 'playwright-results.json'),
    PLAYWRIGHT_OUTPUT_DIR: path.join(artifactsDir, 'test-results'),
    PORT: String(appPort),
    VERCEL_ENV: 'test',
    VITE_APP_URL: appUrl,
    VITE_APP_VERSION: `release-qa-${harness.runId}`,
    VITE_POCKETBASE_URL: pbUrl,
  };
  const unprivilegedEnv = withoutQaSuperuser(env);

  let appProcess;
  let listedTestCount;
  let managedResults;
  let pbProcess;
  let exitStatus = 1;
  let failure;
  const handles = [];

  try {
    const pocketbaseBinary = await preparePocketBaseBinary(pbDir);
    const hookCount = copyHooks(pbDir);
    upsertLocalPocketBaseSuperuser({
      pocketbaseBinary,
      localDir: pbDir,
      email: env.LOCAL_POCKETBASE_ADMIN_EMAIL,
      password: env.LOCAL_POCKETBASE_ADMIN_PASSWORD,
    });

    const pbStdout = openSync(path.join(logsDir, 'pocketbase.stdout.log'), 'a');
    const pbStderr = openSync(path.join(logsDir, 'pocketbase.stderr.log'), 'a');
    handles.push(pbStdout, pbStderr);
    pbProcess = spawn(
      pocketbaseBinary,
      ['serve', `--http=127.0.0.1:${pbPort}`, `--origins=${appUrl}`],
      { cwd: pbDir, env: unprivilegedEnv, stdio: ['ignore', pbStdout, pbStderr] }
    );
    await waitForHttp(`${pbUrl}/api/health`, 'PocketBase', { processHandle: pbProcess });

    runSync({
      command: process.execPath,
      args: [
        'scripts/bootstrap-local-pocketbase.mjs',
        captureExamples ? '--seed-examples' : '--seed',
        ...(harness.suite === 'smoke' ? ['--seed-webkit'] : []),
        '--no-keepalive',
      ],
      env,
      logPath: path.join(logsDir, 'bootstrap.log'),
      label: 'PocketBase bootstrap',
    });
    const randomizerProjectIds = seedRandomizerFixturesForSuite({
      suite: harness.suite,
      env: unprivilegedEnv,
      logsDir,
    });
    const fixtures = await resolveQaFixtures({
      pbUrl,
      email: defaultTestEmail,
      password: defaultTestPassword,
      randomizerProjectIds,
    });
    const webkitFixtures =
      harness.suite === 'smoke'
        ? await resolveQaFixtures({
            pbUrl,
            email: 'webkit-local@example.test',
            password: defaultTestPassword,
            prefix: 'wtest',
          })
        : undefined;
    Object.assign(env, {
      E2E_COLORING_BOOK_ID: fixtures.coloringBookId,
      E2E_COLORING_MEDIUM_ID: fixtures.coloringMediumId,
      E2E_COLORING_PAGE_ID: fixtures.coloringPageId,
      ...(fixtures.randomizerProjectIds.length > 0
        ? { E2E_RANDOMIZER_PROJECT_IDS: fixtures.randomizerProjectIds.join(',') }
        : {}),
    });

    const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
    runSync({
      command: pnpm,
      args: ['build'],
      env: unprivilegedEnv,
      logPath: path.join(logsDir, 'build.log'),
      label: 'Production build',
    });

    const appStdout = openSync(path.join(logsDir, 'app.stdout.log'), 'a');
    const appStderr = openSync(path.join(logsDir, 'app.stderr.log'), 'a');
    handles.push(appStdout, appStderr);
    appProcess = spawn(process.execPath, ['server/local-build-server.js'], {
      cwd: rootDir,
      env: unprivilegedEnv,
      stdio: ['ignore', appStdout, appStderr],
    });
    await waitForHttp(appUrl, 'local build server', { processHandle: appProcess });

    const basePlaywrightArgs = ['exec', 'playwright', 'test', '--config', configPath];
    const playwrightEnv = captureExamples
      ? withoutQaSuperuser(env)
      : deletionPlaywrightEnvironment(env);
    const inventory = harness.smokeGroup ?? harness.suite;
    const filters = harness.smokeGroup ? projectArgs(harness.smokeGroup) : playwrightArgs;
    const listResult = runSync({
      command: pnpm,
      args: [...basePlaywrightArgs, ...filters, '--list'],
      env: playwrightEnv,
      logPath: path.join(logsDir, 'playwright-list.log'),
      label: 'Playwright inventory preflight',
    });
    const listedOutput = `${listResult.stdout}\n${listResult.stderr}`;
    listedTestCount =
      harness.suite === 'legacy'
        ? parseListedTestCount(listedOutput)
        : parseListedInventory(listedOutput, inventory).tests;

    const run = harness.suite === 'smoke' ? runSmokeGroups : runPlaywright;
    const result = await run(
      pnpm,
      [...basePlaywrightArgs, ...playwrightArgs, '--retries=0'],
      playwrightEnv,
      webkitFixtures,
      harness.smokeGroup
    );
    exitStatus = result.status ?? 1;
    if (exitStatus !== 0) failure = `Playwright failed with status ${exitStatus}.`;
    if (harness.suite !== 'legacy') {
      try {
        const structuredReportPath = path.join(artifactsDir, 'playwright-results.json');
        if (!existsSync(structuredReportPath) || statSync(structuredReportPath).size === 0) {
          throw new Error('Playwright structured report is missing or empty.');
        }
        managedResults = validateManagedPlaywrightReport(
          JSON.parse(readFileSync(structuredReportPath, 'utf8')),
          inventory
        );
      } catch (error) {
        exitStatus = 1;
        failure = error instanceof Error ? error.message : String(error);
      }
    }

    console.log('');
    console.log(`Local release QA run: ${runDir}`);
    console.log(`PocketBase hooks synced: ${hookCount}`);
    console.log(`Playwright tests discovered: ${listedTestCount}`);
    console.log(`Report: ${reportPath}`);
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
    console.error(redactQaCredentials(failure, env));
  } finally {
    await stopProcess(appProcess);
    await stopProcess(pbProcess);
    for (const handle of handles) closeSync(handle);
    writeReport({
      appUrl,
      env,
      error: failure,
      listedTestCount,
      logsDir,
      pbUrl,
      playwrightArgs: harness.smokeGroup ? [`--smoke-group=${harness.smokeGroup}`] : playwrightArgs,
      results: managedResults,
      reportPath,
      runDir,
      status: exitStatus === 0 ? 'passed' : `failed with status ${exitStatus}`,
      suite: harness.suite,
    });
    if (!existsSync(reportPath) || statSync(reportPath).size === 0) {
      exitStatus = 1;
      console.error('Local release QA Markdown report is missing or empty.');
    }
  }

  return exitStatus;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runLocalReleaseQa().then(
    status => {
      process.exitCode = status;
    },
    error => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  );
}
