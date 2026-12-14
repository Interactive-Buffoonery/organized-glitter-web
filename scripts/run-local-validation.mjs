#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const summaryRoot = path.join(rootDir, '.tmp', 'local-validation');
const profiles = new Set(['pr', 'release', 'backend', 'cloud', 'ci', 'checks']);

const sharedPhases = [
  ['backend', 'test:ci:backend'],
  ['static', 'test:ci:static'],
  ['unit', 'test:ci:unit'],
  ['react', 'test:ci:react'],
  ['build', 'test:ci:build'],
  ['publication', 'test:publication'],
  ['built-app', 'test:built-app'],
];

const trailingBrowserPhases = [
  ['protected-file-browser', 'test:protected-file-rotation-browser'],
  ['blog-browser', 'qa:blog'],
];

// Sibling jobs in .github/workflows/ci.yml that the ci profile relies on.
const ciJobs = {
  static: 'static-checks',
  unit: 'unit-tests',
  react: 'react-doctor',
  build: 'publication-security',
  publication: 'publication-security',
};

export const ciJobForPhase = name => ciJobs[name];

export function buildPhasePlan(profile, phase) {
  if (phase !== undefined) {
    if (profile !== 'ci') throw new Error('Phase selection requires the ci profile.');
    const selected = buildPhasePlan(profile).filter(([name]) => name === phase);
    if (selected.length !== 1) throw new Error(`Unknown CI phase: ${phase}`);
    return selected;
  }
  if (!profiles.has(profile)) throw new Error(`Unknown validation profile: ${profile}`);
  if (profile === 'backend') return [['backend', 'test:ci:backend']];
  if (profile === 'cloud') return sharedPhases.slice(0, 6);
  if (profile === 'ci') return buildPhasePlan('pr').filter(([name]) => !ciJobForPhase(name));
  // The ci profile's other half, so one PR gate can run on two computers.
  if (profile === 'checks') return buildPhasePlan('pr').filter(([name]) => ciJobForPhase(name));
  return [...sharedPhases, ['browser-smoke', 'qa:browser'], ...trailingBrowserPhases];
}

export function phaseOutcome(name, profile, phase) {
  if (buildPhasePlan(profile, phase).some(([candidate]) => candidate === name)) return 'not-run';
  if (profile === 'checks') return 'delegated-to-ci-profile';
  if (profile !== 'ci') return 'delegated-to-ci';
  return ciJobForPhase(name)
    ? `delegated-to-${ciJobForPhase(name)}`
    : `delegated-to-ci-phase-${name}`;
}

export function parseArgs(argv) {
  let base;
  let profile;
  let phase;
  for (const arg of argv) {
    if (arg.startsWith('--base=')) base = arg.slice('--base='.length);
    else if (arg.startsWith('--phase=')) phase = arg.slice('--phase='.length);
    else if (arg.startsWith('--profile=')) profile = arg.slice('--profile='.length);
    else throw new Error(`Unknown validation argument: ${arg}`);
  }
  if (!base) throw new Error('Local validation requires an explicit --base=<git-ref>.');
  if (!profiles.has(profile)) throw new Error(`Unknown validation profile: ${profile}`);
  const smokeGroup = phase?.match(/^browser-smoke-(chromium|webkit)$/)?.[1];
  if (smokeGroup) phase = 'browser-smoke';
  buildPhasePlan(profile, phase);
  return { base, profile, phase, smokeGroup };
}

const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    ...options,
  });
  if (result.error) throw result.error;
  return result;
};

const requiredOutput = (command, args, label) => {
  const result = run(command, args);
  if (result.status !== 0 || typeof result.stdout !== 'string' || !result.stdout.trim()) {
    throw new Error(`Could not determine ${label}.`);
  }
  return result.stdout.trim();
};

const hash = value => createHash('sha256').update(value).digest('hex');

const hashFile = relativePath => hash(readFileSync(path.join(rootDir, relativePath)));

const buildConfigDigest = () => {
  const configFiles = ['package.json', 'vite.config.ts', 'blog/astro.config.mjs'];
  const input = configFiles.map(file => `${file}\0${hashFile(file)}`).join('\0');
  return hash(input);
};

export const dirtyIdentity = (directory = rootDir) => {
  const status = run('git', ['status', '--porcelain=v1', '-z'], { cwd: directory });
  const diff = run('git', ['diff', '--binary', 'HEAD'], { cwd: directory });
  const staged = run('git', ['diff', '--binary', '--cached', 'HEAD'], { cwd: directory });
  const untracked = run('git', ['ls-files', '--others', '--exclude-standard', '-z'], {
    cwd: directory,
  });
  for (const result of [status, diff, staged, untracked]) {
    if (result.status !== 0 || typeof result.stdout !== 'string') {
      throw new Error('Could not determine the local tree identity.');
    }
  }
  const digest = createHash('sha256')
    .update(status.stdout)
    .update('\0')
    .update(diff.stdout)
    .update('\0')
    .update(staged.stdout);
  const untrackedPaths = untracked.stdout.split('\0').filter(Boolean).sort();
  for (const relativePath of untrackedPaths) {
    const absolutePath = path.join(directory, relativePath);
    const file = lstatSync(absolutePath);
    digest.update('\0').update(relativePath).update('\0');
    digest.update(file.isSymbolicLink() ? readlinkSync(absolutePath) : readFileSync(absolutePath));
  }
  return {
    dirty: status.stdout.length > 0,
    digest: digest.digest('hex'),
  };
};

const publicBuildEnvironmentKeys = [
  'APP_TEST_ENV',
  'BLOG_ENABLED',
  'MAILPOET_IFRAME_URL',
  'PUBLIC_IMAGE_ORIGINS',
  'VITE_APP_URL',
  'VITE_APP_VERSION',
  'VITE_POCKETBASE_URL',
  'VITE_SUPPORT_URL',
  'VITE_UPDATES_URL',
  'WORDPRESS_API_URL',
  'WORDPRESS_CONTACT_URL',
];

export const publicBuildEnvironmentDigest = env =>
  hash(
    JSON.stringify(
      Object.fromEntries(publicBuildEnvironmentKeys.map(key => [key, env[key] ?? null]))
    )
  );

export const localBuildEnvironmentFilesDigest = (directory = rootDir) => {
  const digest = createHash('sha256');
  for (const relativePath of ['.env', '.env.local', '.env.production', '.env.production.local']) {
    const file = path.join(directory, relativePath);
    digest.update(relativePath).update('\0');
    if (existsSync(file)) digest.update(readFileSync(file));
    digest.update('\0');
  }
  return digest.digest('hex');
};

const credentialEnvironmentKey =
  /(?:TOKEN|SECRET|PASSWORD|PASSCODE|PRIVATE_KEY|API_KEY|ACCESS_KEY|AUTH|COOKIE|CREDENTIAL)/i;

const safeChildEnvironment = env =>
  Object.fromEntries(Object.entries(env).filter(([key]) => !credentialEnvironmentKey.test(key)));

export const validationEnvironment = (baseSha, env = process.env) => ({
  ...safeChildEnvironment(env),
  CI_BASE_REF: baseSha,
  CI_BASE_SHA: baseSha,
});

export const environmentForPhase = (phase, baseSha, env = process.env, headSha = baseSha) => {
  const environment = validationEnvironment(baseSha, env);
  if (phase !== 'build') return environment;
  return {
    ...environment,
    APP_TEST_ENV: 'test',
    VITE_APP_URL: 'http://127.0.0.1:3000',
    VITE_APP_VERSION: `local-validation-${headSha.slice(0, 12)}`,
    VITE_POCKETBASE_URL: 'http://127.0.0.1:8090',
  };
};

const repositoryIdentity = base => ({
  base: {
    ref: base,
    sha: requiredOutput('git', ['rev-parse', '--verify', `${base}^{commit}`], 'base commit'),
  },
  head: {
    commit: requiredOutput('git', ['rev-parse', 'HEAD'], 'HEAD commit'),
    tree: requiredOutput('git', ['rev-parse', 'HEAD^{tree}'], 'HEAD tree'),
    ...dirtyIdentity(),
  },
});

const toolIdentity = () => ({
  git: requiredOutput('git', ['version'], 'Git version'),
  gitleaksExpected: '8.30.1',
  node: process.version,
  pnpm: requiredOutput(
    process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
    ['--version'],
    'pnpm version'
  ),
});

const round = value => Math.round(value * 100) / 100;

/** Host load and CPU capacity only; no process list, arguments, or environment. */
export function hostLoadSnapshot({
  platform = process.platform,
  loadavg = os.loadavg,
  availableParallelism = os.availableParallelism,
} = {}) {
  const loadAverage = loadavg().map(round);
  return {
    loadAverage:
      platform === 'win32' && loadAverage.every(value => value === 0) ? null : loadAverage,
    availableParallelism: availableParallelism(),
  };
}

/** A non-blocking note when the host is already busy before the gate starts. */
export function hostLoadAdvisory({ loadAverage, availableParallelism }) {
  if (!loadAverage || loadAverage[0] < availableParallelism) return null;
  return (
    `Advisory: the 1-minute load average is ${loadAverage[0]} with ${availableParallelism} ` +
    'available CPU threads. Concurrent builds, browser validation, or another test run can push ' +
    'unit tests toward their timeouts. Validation continues.'
  );
}

export function formatValidationReport(summary) {
  return [
    '# Local PocketBase and CI results',
    '',
    `Result: ${summary.outcome}`,
    ...(summary.selectedPhase
      ? [`CI phase: ${summary.selectedPhase}. Complete PR validation requires every sibling phase.`]
      : []),
    ...(summary.profile === 'cloud'
      ? [
          'Browser coverage: delegated to CI, not passed locally.',
          'Complete PR validation: not established by this cloud profile.',
        ]
      : []),
    ...(summary.profile === 'checks'
      ? ['Backend and browser phases: run by pnpm test:pr:ci on the same commit.']
      : []),
    ...(summary.profile === 'ci'
      ? ['Static, unit, React, build, and publication: run by sibling CI jobs.']
      : []),
    `Computer: ${summary.platform.operatingSystem}/${summary.platform.architecture}`,
    `Source: ${summary.repository.head?.commit ?? 'unavailable'}`,
    `Comparison baseline: ${summary.repository.base.sha ?? summary.repository.base.ref}`,
    ...(summary.host
      ? [
          `Host load at start: ${summary.host.loadAverage?.join(', ') ?? 'unavailable'} ` +
            `(${summary.host.availableParallelism} CPU threads)`,
        ]
      : []),
    ...(summary.failure ? ['', `Failure: ${summary.failure}`] : []),
    '',
    '| Phase | Result | Seconds | Exit code |',
    '| --- | --- | --- | --- |',
    ...summary.phases.map(
      phase =>
        `| ${phase.name} | ${phase.outcome} | ${((phase.durationMs || 0) / 1000).toFixed(1)} | ${phase.exitCode ?? ''} |`
    ),
    '',
    'PocketBase tests boot local checksum-verified binaries with synthetic data.',
    'This report does not verify hosted hooks or migrations.',
    '',
  ].join('\n');
}

const writeSummary = (summaryPath, summary) => {
  writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
  writeFileSync(path.join(path.dirname(summaryPath), 'report.md'), formatValidationReport(summary));
};

export function recordPhaseFailure(phase, error, startedAtMs, finishedAtMs = Date.now()) {
  const errorCode =
    error &&
    typeof error === 'object' &&
    typeof error.code === 'string' &&
    /^[A-Z][A-Z0-9_]{0,31}$/.test(error.code)
      ? ` (${error.code})`
      : '';
  phase.durationMs = finishedAtMs - startedAtMs;
  phase.error = `Child process launch failed${errorCode}.`;
  phase.exitCode = null;
  phase.outcome = 'failed';
}

export function runAdvisoryNativeReport(base, runDir, runFn = run, env = process.env) {
  if (env.CI) return { outcome: 'skipped', reason: 'Local-only report.' };
  const output = path.join(runDir, 'native-sync');
  try {
    const result = runFn(
      process.execPath,
      [
        path.join(rootDir, 'scripts/native-sync-report.mjs'),
        `--base=${base}`,
        `--output=${output}`,
      ],
      { env: validationEnvironment(base, env), stdio: 'inherit', encoding: undefined }
    );
    if (result.status !== 0 || !existsSync(path.join(output, 'report.json'))) {
      return { outcome: 'unavailable', reason: 'Compatibility remains unverified.' };
    }
    const report = JSON.parse(readFileSync(path.join(output, 'report.json'), 'utf8'));
    return {
      outcome: report.outcome,
      integration: report.integration.outcome,
      reportPath: path.join(output, 'report.md'),
    };
  } catch {
    return { outcome: 'unavailable', reason: 'Compatibility remains unverified.' };
  }
}

export function runLocalValidation(argv = process.argv.slice(2)) {
  const { base, profile, phase: selectedPhase, smokeGroup } = parseArgs(argv);
  const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}-${profile}`;
  const runDir = path.join(summaryRoot, runId);
  const summaryPath = path.join(runDir, 'summary.json');
  mkdirSync(runDir, { recursive: true });

  const summary = {
    schemaVersion: 1,
    profile,
    selectedPhase: smokeGroup ? `browser-smoke-${smokeGroup}` : selectedPhase,
    runId,
    startedAt: new Date().toISOString(),
    outcome: 'running',
    repository: { base: { ref: base }, head: null },
    platform: {
      architecture: process.arch,
      operatingSystem: process.platform,
      release: os.release(),
    },
    host: hostLoadSnapshot(),
    tools: null,
    inputs: null,
    nativeSync: { outcome: 'not-run', reason: 'PocketBase validation must pass first.' },
    phases: buildPhasePlan(['cloud', 'ci', 'checks'].includes(profile) ? 'pr' : profile).map(
      ([name, script]) => ({
        name,
        script,
        outcome: phaseOutcome(name, profile, selectedPhase),
      })
    ),
  };
  writeSummary(summaryPath, summary);
  process.stdout.write(`Local validation summary: ${summaryPath}\n`);
  process.stdout.write(`Local validation report: ${path.join(runDir, 'report.md')}\n`);
  const loadAdvisory = hostLoadAdvisory(summary.host);
  if (loadAdvisory) process.stdout.write(`${loadAdvisory}\n`);

  let initialization = 'repository identity';
  try {
    summary.repository = repositoryIdentity(base);
    initialization = 'tool versions';
    summary.tools = toolIdentity();
    initialization = 'validation inputs';
    const buildEnvironment = environmentForPhase(
      'build',
      summary.repository.base.sha,
      process.env,
      summary.repository.head.commit
    );
    summary.inputs = {
      lockfileSha256: hashFile('pnpm-lock.yaml'),
      buildConfigSha256: buildConfigDigest(),
      localBuildEnvironmentFilesSha256: localBuildEnvironmentFilesDigest(),
      publicBuildEnvironmentSha256: publicBuildEnvironmentDigest(buildEnvironment),
    };
  } catch {
    summary.outcome = 'failed';
    summary.failure = `Could not initialize ${initialization}. Check the comparison ref, Git, pnpm, and local inputs before retrying.`;
    summary.finishedAt = new Date().toISOString();
    writeSummary(summaryPath, summary);
    process.stderr.write(`${summary.failure}\n`);
    return 1;
  }
  writeSummary(summaryPath, summary);
  const repository = summary.repository;

  const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
  for (const [name, script] of buildPhasePlan(profile, selectedPhase)) {
    const startedAt = new Date();
    const phase = summary.phases.find(phase => phase.name === name);
    Object.assign(phase, { startedAt: startedAt.toISOString(), outcome: 'running' });
    writeSummary(summaryPath, summary);
    process.stdout.write(`\n[local-validation] ${name}: pnpm ${script}\n`);
    let result;
    try {
      const args = smokeGroup ? [script, `--smoke-group=${smokeGroup}`] : [script];
      result = run(pnpm, args, {
        env: environmentForPhase(name, repository.base.sha, process.env, repository.head.commit),
        stdio: 'inherit',
        encoding: undefined,
      });
    } catch (error) {
      recordPhaseFailure(phase, error, startedAt.getTime());
      summary.outcome = 'failed';
      summary.failure = phase.error;
      summary.finishedAt = new Date().toISOString();
      writeSummary(summaryPath, summary);
      return 1;
    }
    phase.durationMs = Date.now() - startedAt.getTime();
    phase.exitCode = result.status;
    phase.outcome = result.status === 0 ? 'passed' : 'failed';
    writeSummary(summaryPath, summary);
    if (result.status !== 0) {
      summary.outcome = 'failed';
      summary.finishedAt = new Date().toISOString();
      writeSummary(summaryPath, summary);
      return result.status ?? 1;
    }
    if (name === 'backend' && profile !== 'backend') {
      summary.nativeSync = runAdvisoryNativeReport(base, runDir);
      writeSummary(summaryPath, summary);
    }
  }

  summary.outcome = profile === 'cloud' ? 'cloud-checks-passed' : 'passed';
  summary.finishedAt = new Date().toISOString();
  writeSummary(summaryPath, summary);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = runLocalValidation();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
