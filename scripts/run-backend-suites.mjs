#!/usr/bin/env node

import { spawn } from 'node:child_process';
import { appendFileSync, closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  installPocketBase,
  POCKETBASE_BASELINE_VERSION,
  POCKETBASE_VERSION,
} from './install-pocketbase.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Each suite starts its own PocketBase on a free port with its own data directory.
const backendSuites = [
  'pb:test:examples',
  'pb:validate:schema',
  'pb:validate:migrations',
  'pb:validate:upgrade',
  'pb:test:index-evidence',
  'pb:test:protected-file-upgrade',
  'pb:test:auth-verification',
  'pb:test:feedback',
  'pb:test:native-oauth-association',
  'pb:test:auth-step-up',
  'pb:test:native-apple',
  'pb:test:archive-restore-v3',
  'pb:test:mobile-sync',
  'pb:test:stats',
  'pb:test:account-deletion',
  'pb:test:restore-verified-rules',
  'pb:test:verification-email',
  'pb:test:legacy-migration-guard',
  'pb:test:color-keys',
  'pb:test:crafting-activity',
  'pb:test:import-storage',
  'pb:test:tag-names',
  'pb:test:server-failures',
  'pb:test:collections',
];

// Suites write to files, not pipes, so they can still finish and stop their
// PocketBase servers if this process is killed.
const runSuite = ({ command, args }, logFile) =>
  new Promise(resolve => {
    const log = openSync(logFile, 'w');
    const child = spawn(command, args, { cwd: root, stdio: ['ignore', log, log] });
    closeSync(log);
    child.on('error', error => appendFileSync(logFile, `${error.message}\n`));
    child.on('close', code => resolve(code === 0));
  });

export async function runSuites(suites, { concurrency }) {
  const logs = mkdtempSync(path.join(tmpdir(), 'backend-suites-'));
  const queue = [...suites.entries()];
  const passed = new Set();
  const work = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [index, suite] = next;
      const logFile = path.join(logs, `${index}.log`);
      const startedAt = Date.now();
      console.log(`[start] ${suite.name} (${logFile})`);
      if (await runSuite(suite, logFile)) passed.add(suite.name);
      const status = passed.has(suite.name) ? 'pass' : 'FAIL';
      const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
      console.log(`\n[${status}] ${suite.name} (${seconds}s)\n${readFileSync(logFile, 'utf8')}`);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, work));
  rmSync(logs, { recursive: true });

  const failed = suites.map(({ name }) => name).filter(name => !passed.has(name));
  if (failed.length) {
    console.error(`\nBackend suites failed: ${failed.join(', ')}`);
    process.exitCode = 1;
  } else {
    console.log(`\nAll ${suites.length} backend suites passed.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Download each binary once before the suites share it.
  for (const destination of [
    '.tmp/test-tools/pocketbase',
    `.tmp/pocketbase-cache/${POCKETBASE_VERSION}/pocketbase`,
  ]) {
    await installPocketBase({ destination: path.join(root, destination) });
  }
  await installPocketBase({
    destination: path.join(root, `.tmp/pocketbase-cache/${POCKETBASE_BASELINE_VERSION}/pocketbase`),
    version: POCKETBASE_BASELINE_VERSION,
  });

  await runSuites(
    backendSuites.map(name => ({ name, command: 'pnpm', args: ['run', name] })),
    { concurrency: Math.min(4, availableParallelism()) }
  );
}
