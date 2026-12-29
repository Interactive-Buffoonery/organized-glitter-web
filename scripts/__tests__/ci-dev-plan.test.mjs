import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { expect, it } from 'vitest';
import { devProfile } from '../ci-scope.mjs';
import { buildPhasePlan } from '../run-local-validation.mjs';

const jobs = parse(readFileSync('.github/workflows/ci.yml', 'utf8')).jobs;

it.each([
  ['pull_request', 'src/Home.tsx', 'smoke'],
  ['merge_group', 'src/Home.tsx', 'checks'],
  ['merge_group', 'pb_hooks/auth.js', 'backend'],
  ['pull_request', 'docs/help.md', 'checks'],
  ['pull_request', 'scripts/run-local-validation.mjs', 'full'],
  ['push', 'src/Home.tsx', 'full'],
])('selects %s checks for %s', (event, path, profile) => {
  expect(devProfile(event, 'dev', [path])).toBe(profile);
  expect(devProfile(event, 'main', [path])).toBe('full');
});

it.each([
  'blog/src/layouts/BlogLayout.astro',
  'blog/package.json',
  'src/blog-navigation.tsx',
  'src/components/layout/BlogNavigation.tsx',
  'src/components/theme/AccountThemeSync.tsx',
  'src/lib/betaSite.ts',
  'src/styles/palettes.css',
])('runs blog validation before merging changes to %s', path => {
  expect(devProfile('pull_request', 'dev', ['src/Home.tsx', path])).toBe('full');
});

it.each([
  [['src/Card.test.tsx'], 'checks', 'checks'],
  [['src/Card.tsx', 'src/Card.test.tsx'], 'smoke', 'checks'],
  [['docs/pocketbase/hooks.md', 'e2e/RUNNING-AGAINST-PREVIEW.md'], 'checks', 'checks'],
  [['e2e/authenticated/appearance-local.spec.ts', 'src/Card.tsx'], 'smoke', 'smoke'],
  [['scripts/managed-browser-inventory.json'], 'smoke', 'smoke'],
  [['e2e/authenticated/appearance-local.spec.ts', 'pb_hooks/save.js'], 'full', 'full'],
])('combines dev checks for %j', (paths, pr, queue) => {
  expect(devProfile('pull_request', 'dev', paths)).toBe(pr);
  expect(devProfile('merge_group', 'dev', paths)).toBe(queue);
  expect(devProfile('pull_request', 'main', paths)).toBe('full');
});

it.each([
  'src/sw.ts',
  'src/utils/pwa/automaticReload.ts',
  'src/hooks/usePWAInstall.ts',
  'src/content/not-found.json',
  'index.html',
  'src/html/startup-error.html',
  'public/_headers',
  'public/_redirects',
  'public/404.html',
  'public/js/loading.js',
])('keeps built-app coverage for %s alongside smoke changes', path => {
  for (const event of ['pull_request', 'merge_group']) {
    expect(devProfile(event, 'dev', [path])).toBe('full');
    expect(devProfile(event, 'dev', ['scripts/managed-browser-inventory.json', path])).toBe('full');
  }
});

it('accepts only the planned phase skips', () => {
  const gate = jobs['complete-pr'].steps[0].run;
  for (const [profile, backend, browser] of [
    ['checks', 'skipped', 'skipped'],
    ['backend', 'success', 'skipped'],
    ['smoke', 'skipped', 'success'],
    ['full', 'success', 'success'],
  ]) {
    const run = (back, web) =>
      spawnSync('bash', ['-c', gate], {
        env: {
          PROFILE: profile,
          SCOPE_RESULT: 'success',
          BACKEND_RESULT: back,
          VALIDATION_RESULT: web,
        },
      }).status;
    expect(run(backend, browser)).toBe(0);
    expect(run('failure', browser)).not.toBe(0);
    expect(run(backend, 'cancelled')).not.toBe(0);
    expect(run(backend, browser === 'success' ? 'skipped' : 'success')).not.toBe(0);
  }
});

it('runs both unit shards and every planned browser phase', () => {
  expect(jobs['unit-tests'].strategy.matrix.shard).toStrictEqual([1, 2]);
  expect(jobs['unit-tests'].steps.at(-1).run).toContain('--shard=${{ matrix.shard }}/2');
  const [smoke, full] = jobs['validation-phase'].strategy.matrix.phase
    .match(/\[".*?"\]/g)
    .map(list => JSON.parse(list));
  expect(smoke).toStrictEqual(['browser-smoke', 'overview-browser']);
  expect(['backend', ...full]).toStrictEqual(buildPhasePlan('ci').map(([name]) => name));
});

it('fails the React review job when the review fails', () => {
  const step = jobs['react-doctor'].steps.find(({ run }) => run === 'pnpm test:ci:react');
  expect(step).toBeDefined();
  expect(step['continue-on-error']).toBeUndefined();
});

it('requires a successful publication job even when reusing its exact queue receipt', () => {
  const job = jobs['publication-security'];
  expect(job.if).toBeUndefined();
  expect(
    job.steps
      .filter(step => step.if === "needs.scope.outputs.reused_run == ''")
      .map(step => step.run)
      .filter(Boolean)
  ).toStrictEqual(['pnpm test:ci:build', 'pnpm test:publication']);
  expect(job.steps.at(-1).run).toContain('^[1-9][0-9]*$');
});

it('lets only jobs that verify the lockfile policy save the dependency cache', () => {
  const setups = Object.entries(jobs).flatMap(([name, job]) =>
    job.steps
      .filter(step => step.uses === './.github/actions/setup-project')
      .map(step => [name, step.with?.['verify-lockfile'] !== false, job['cache-mode']])
  );
  expect(setups).toStrictEqual([
    ['static-checks', true, undefined],
    ['unit-tests', false, 'read'],
    ['react-doctor', false, 'read'],
    ['publication-security', false, 'read'],
    ['backend-validation', false, 'read'],
    ['validation-phase', true, undefined],
  ]);
  expect(jobs.result.needs).toContain('static-checks');
});
