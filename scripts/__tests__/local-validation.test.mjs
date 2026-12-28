import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import { requiredJobs } from '../ci-result.mjs';
import {
  buildPhasePlan,
  ciJobForPhase,
  phaseOutcome,
  parseArgs,
  formatValidationReport,
} from '../run-local-validation.mjs';

describe('local validation orchestrator', () => {
  it('partitions all CI phases exactly once and rejects invalid selectors', () => {
    const phases = buildPhasePlan('ci').map(([name]) => name);
    expect(phases.flatMap(phase => buildPhasePlan('ci', phase))).toEqual(buildPhasePlan('ci'));
    expect(() => buildPhasePlan('ci', 'static')).toThrow();
    expect(() => parseArgs(['--profile=pr', '--base=origin/dev', '--phase=backend'])).toThrow();
    expect(() => parseArgs(['--profile=ci', '--base=origin/dev', '--phase=typo'])).toThrow();
    expect(parseArgs(['--profile=ci', '--base=origin/dev', '--phase=backend']).phase).toBe(
      'backend'
    );
    expect(phaseOutcome('backend', 'ci', 'backend')).toBe('not-run');
    expect(phaseOutcome('built-app', 'ci', 'backend')).toBe('delegated-to-ci-phase-built-app');
    expect(phaseOutcome('static', 'ci', 'backend')).toBe('delegated-to-static-checks');
  });

  it('runs every CI phase in an isolated job and fails closed on the matrix result', () => {
    const workflow = readFileSync(
      new URL('../../.github/workflows/ci.yml', import.meta.url),
      'utf8'
    );
    const backend = workflow.split('  backend-validation:')[1]?.split('  validation-phase:')[0];
    const browser = workflow.split('  validation-phase:')[1]?.split('  complete-pr:')[0];
    expect(backend).toContain('run: pnpm test:pr:ci --phase=backend');
    expect(backend).not.toContain('container:');
    for (const [phase] of buildPhasePlan('ci').slice(1)) expect(browser).toContain(`"${phase}"`);
    expect(browser).toContain('fail-fast: false');
    expect(browser).toContain('run: pnpm test:pr:ci --phase=${{ matrix.phase }}');
    expect(browser).toContain('image: ${{ needs.browser-image.outputs.image }}');
    const trustCheckout = 'run: git config --global --add safe.directory "$GITHUB_WORKSPACE"';
    expect(browser).toContain(trustCheckout);
    expect(browser.indexOf(trustCheckout)).toBeLessThan(
      browser.indexOf('uses: ./.github/actions/setup-project')
    );
    expect(browser).not.toMatch(/playwright install(?:-deps)?/);
    expect(workflow).toContain('run: node scripts/resolve-playwright-image.mjs');
    expect(workflow).toContain('needs: [scope, backend-validation, validation-phase]');
    expect(workflow).toContain('BACKEND_RESULT: ${{ needs.backend-validation.result }}');
    expect(workflow).toContain('VALIDATION_RESULT: ${{ needs.validation-phase.result }}');
  });

  it('rejects every incomplete matrix outcome at the required gate', () => {
    const workflow = readFileSync(
      new URL('../../.github/workflows/ci.yml', import.meta.url),
      'utf8'
    );
    const gate = workflow.split('  complete-pr:')[1].split('  result:')[0];
    const command = gate.split('        run: |\n')[1];
    const success = {
      PROFILE: 'full',
      SCOPE_RESULT: 'success',
      BACKEND_RESULT: 'success',
      VALIDATION_RESULT: 'success',
      REUSED_RUN: '',
    };
    expect(spawnSync('bash', ['-c', command], { env: success }).status).toBe(0);
    for (const phase of ['SCOPE_RESULT', 'BACKEND_RESULT', 'VALIDATION_RESULT']) {
      for (const outcome of ['failure', 'cancelled', 'skipped', '']) {
        expect(
          spawnSync('bash', ['-c', command], { env: { ...success, [phase]: outcome } }).status
        ).not.toBe(0);
      }
    }
  });

  it('requires the dev push to match the merge queue proof before skipping validation', () => {
    const workflow = readFileSync(
      new URL('../../.github/workflows/ci.yml', import.meta.url),
      'utf8'
    );
    const scope = workflow.split('  scope:')[1].split('  static-checks:')[0];
    expect(scope).toContain("github.event_name == 'push' && github.ref == 'refs/heads/dev'");
    expect(scope).toContain('!github.event.created && !github.event.forced');
    expect(scope).toContain('CI_BASE_SHA: ${{ steps.scope.outputs.base_sha }}');
    expect(workflow).toContain("github.event.merge_group.base_ref == 'refs/heads/dev'");
    const gate = workflow.split('  complete-pr:')[1].split('  result:')[0];
    expect(gate).toContain('REUSED_RUN: ${{ needs.scope.outputs.reused_run }}');
    const command = gate.split('        run: |\n')[1];
    const reuse = {
      PROFILE: 'reused',
      SCOPE_RESULT: 'success',
      BACKEND_RESULT: 'skipped',
      VALIDATION_RESULT: 'skipped',
      REUSED_RUN: '42',
    };
    expect(spawnSync('bash', ['-c', command], { env: reuse }).status).toBe(0);
    for (const profile of ['full', 'checks', 'backend', 'smoke']) {
      expect(
        spawnSync('bash', ['-c', command], { env: { ...reuse, PROFILE: profile } }).status
      ).not.toBe(0);
    }
    expect(scope).toContain(
      "steps.reuse.outputs.reused_run && 'reused' || steps.scope.outputs.profile"
    );
    for (const run of ['', 'true', '0', '-42', '042']) {
      expect(
        spawnSync('bash', ['-c', command], { env: { ...reuse, REUSED_RUN: run } }).status
      ).not.toBe(0);
    }
    for (const phase of ['SCOPE_RESULT', 'BACKEND_RESULT', 'VALIDATION_RESULT']) {
      for (const outcome of ['failure', 'cancelled', 'skipped', 'success', '']) {
        if (outcome === reuse[phase]) continue;
        expect(
          spawnSync('bash', ['-c', command], { env: { ...reuse, [phase]: outcome } }).status
        ).not.toBe(0);
      }
    }
  });

  it('keeps publication security required even when other checks qualify for reuse', () => {
    const workflow = readFileSync(
      new URL('../../.github/workflows/ci.yml', import.meta.url),
      'utf8'
    );
    const publication = workflow.split('  publication-security:')[1].split('  browser-image:')[0];
    expect(publication).not.toMatch(/^    if:/m);
    expect(publication).toContain('run: pnpm test:ci:build');
    expect(publication).toContain('run: pnpm test:publication');
  });

  it('runs the same managed browser phase for PR and release validation', () => {
    expect(buildPhasePlan('release')).toEqual(buildPhasePlan('pr'));
  });

  it('delegates built-app browser suites from cloud to complete PR validation', () => {
    const builtApp = ['built-app', 'test:built-app'];
    expect(buildPhasePlan('pr')).toContainEqual(builtApp);
    expect(buildPhasePlan('release')).toContainEqual(builtApp);
    expect(buildPhasePlan('ci')).toContainEqual(builtApp);
    expect(buildPhasePlan('cloud')).not.toContainEqual(builtApp);
    const config = readFileSync(
      new URL('../../playwright.built-app.config.ts', import.meta.url),
      'utf8'
    );
    for (const spec of ['cold-load', 'not-found', 'pwa-navigation']) {
      expect(config).toContain(`testMatch: '${spec}.spec.ts'`);
    }
  });

  it('cloud checks retain every non-browser PR phase and delegate every browser phase', () => {
    const pr = buildPhasePlan('pr');
    const cloud = buildPhasePlan('cloud');
    const browserPhases = [
      'built-app',
      'browser-smoke',
      'overview-browser',
      'protected-file-browser',
      'blog-browser',
    ];
    expect(cloud).toEqual(pr.filter(([name]) => !browserPhases.includes(name)));
    const report = formatValidationReport({
      profile: 'cloud',
      outcome: 'cloud-checks-passed',
      platform: { operatingSystem: 'linux', architecture: 'x64' },
      repository: { base: { sha: 'abc' }, head: { commit: 'def' } },
      phases: pr.map(([name]) => ({
        name,
        outcome: browserPhases.includes(name) ? 'delegated-to-ci' : 'passed',
      })),
    });
    for (const name of browserPhases) expect(report).toContain(`| ${name} | delegated-to-ci |`);
    expect(report).toContain('Browser coverage: delegated to CI, not passed locally.');
    expect(report).toContain('Complete PR validation: not established by this cloud profile.');
    expect(parseArgs(['--profile=cloud', '--base=origin/dev']).profile).toBe('cloud');
  });

  it('ci profile keeps PR phase order and hands every other phase to a required CI job', () => {
    const pr = buildPhasePlan('pr');
    const ci = buildPhasePlan('ci');
    expect(ci).toEqual(pr.filter(([name]) => !ciJobForPhase(name)));
    expect(ci.map(([name]) => name)).toEqual([
      'backend',
      'built-app',
      'browser-smoke',
      'overview-browser',
      'protected-file-browser',
      'blog-browser',
    ]);
    for (const [name] of pr.filter(([name]) => ciJobForPhase(name))) {
      expect(requiredJobs).toContain(ciJobForPhase(name));
    }
    expect(parseArgs(['--profile=ci', '--base=origin/dev']).profile).toBe('ci');
  });

  it('ci profile reports delegated phases and their sibling job', () => {
    const report = formatValidationReport({
      profile: 'ci',
      outcome: 'failed',
      failure: 'browser-smoke exited 1.',
      platform: { operatingSystem: 'linux', architecture: 'x64' },
      repository: { base: { sha: 'abc' }, head: { commit: 'def' } },
      phases: buildPhasePlan('pr').map(([name]) => ({
        name,
        outcome: ciJobForPhase(name) ? `delegated-to-${ciJobForPhase(name)}` : 'not-run',
      })),
    });
    expect(report).toContain('| static | delegated-to-static-checks |');
    expect(report).toContain('| unit | delegated-to-unit-tests |');
    expect(report).toContain('| react | delegated-to-react-doctor |');
    expect(report).toContain('| build | delegated-to-publication-security |');
    expect(report).toContain('| publication | delegated-to-publication-security |');
    expect(report).toContain('Failure: browser-smoke exited 1.');
    expect(report).toContain(
      'Static, unit, React, build, and publication: run by sibling CI jobs.'
    );
  });

  it('checks profile runs exactly the PR phases the ci profile leaves out', () => {
    const pr = buildPhasePlan('pr');
    const checks = buildPhasePlan('checks');
    expect(checks.map(([name]) => name)).toEqual([
      'static',
      'unit',
      'react',
      'build',
      'publication',
    ]);
    expect([...checks, ...buildPhasePlan('ci')].sort()).toEqual([...pr].sort());
    expect(parseArgs(['--profile=checks', '--base=origin/dev']).profile).toBe('checks');
    expect(() => parseArgs(['--profile=checks', '--base=origin/dev', '--phase=unit'])).toThrow();
    const report = formatValidationReport({
      profile: 'checks',
      outcome: 'passed',
      platform: { operatingSystem: 'darwin', architecture: 'arm64' },
      repository: { base: { sha: 'abc' }, head: { commit: 'def' } },
      phases: pr.map(([name]) => ({ name, outcome: phaseOutcome(name, 'checks') })),
    });
    expect(report).toContain('| backend | delegated-to-ci-profile |');
    expect(report).toContain('| browser-smoke | delegated-to-ci-profile |');
    expect(report).toContain('| unit | not-run |');
    expect(report).toContain(
      'Backend and browser phases: run by pnpm test:pr:ci on the same commit.'
    );
  });

  it('complete PR CI job runs the ci profile and the result job requires every sibling', () => {
    const workflow = readFileSync(
      new URL('../../.github/workflows/ci.yml', import.meta.url),
      'utf8'
    );
    expect(workflow).toContain('run: pnpm test:pr:ci --phase=${{ matrix.phase }}');
    expect(workflow).toContain('.tmp/local-validation/*-ci/report.md');
    expect(workflow).toMatch(
      /needs: \[scope, static-checks, unit-tests, react-doctor, publication-security, complete-pr\]/
    );
  });

  it('delegated CI jobs check out the same PR head commit as complete PR validation', () => {
    const workflow = readFileSync(
      new URL('../../.github/workflows/ci.yml', import.meta.url),
      'utf8'
    );
    const headRef = 'ref: ${{ github.event.pull_request.head.sha || github.sha }}';
    const jobs = new Set(
      buildPhasePlan('pr')
        .map(([name]) => ciJobForPhase(name))
        .filter(Boolean)
    );
    for (const job of [...jobs, 'browser-image', 'backend-validation', 'validation-phase']) {
      const block = workflow.split(`\n  ${job}:\n`)[1]?.split(/\n  [a-z-]+:\n/)[0];
      expect(block, job).toContain(headRef);
    }
  });
});
