import { expect, it } from 'vitest';
import config from '../../playwright.ci.config';
import { smokeGroups, smokeEnvironment, combineSmokeReports } from '../run-local-release-qa.mjs';

it('isolates login state and project data for each single-worker browser run', () => {
  expect(config.workers).toBe(1);
  const projects = config.projects!;
  const names = projects.map(project => project.name).filter(name => !name?.startsWith('setup'));
  expect(Object.values(smokeGroups).flat().sort()).toStrictEqual(names.sort());
  const env = {
    E2E_TEST_EMAIL: 'sarah-local@example.test',
    E2E_STORAGE_STATE: '/run/auth/user.json',
    E2E_FIXTURE_PROJECT_ID: 'localproject003',
    PLAYWRIGHT_JSON_OUTPUT_FILE: '/run/results.json',
    PLAYWRIGHT_OUTPUT_DIR: '/run/results',
  };
  for (const [group, names] of Object.entries(smokeGroups)) {
    const worker = smokeEnvironment(group, env, {
      projectId: 'wtestproject003',
      coloringPageId: 'second-page',
    });
    const webkit = group === 'webkit';
    expect(worker.E2E_TEST_EMAIL).toBe(webkit ? 'webkit-local@example.test' : env.E2E_TEST_EMAIL);
    expect(worker.E2E_STORAGE_STATE).toBe(webkit ? '/run/auth/webkit.json' : env.E2E_STORAGE_STATE);
    expect(worker.E2E_FIXTURE_PROJECT_ID).toBe(webkit ? 'wtestproject003' : 'localproject003');
    const project = projects.find(p => p.use?.storageState && names.includes(p.name!));
    expect(project?.name).toBe(webkit ? 'mobile-webkit-smoke' : 'authenticated-chromium-smoke');
    expect(project?.dependencies).toStrictEqual([webkit ? 'setup-webkit' : 'setup']);
  }
});

it('preserves a failed browser run and its errors when combining worker reports', () => {
  const stats = { expected: 2, skipped: 0, unexpected: 0, flaky: 0 };
  const result = combineSmokeReports([
    { runStatus: 'passed', suites: [{ title: 'first' }], errors: [], stats },
    {
      runStatus: 'failed',
      suites: [{ title: 'second' }],
      errors: [{ type: 'global' }],
      stats: { ...stats, unexpected: 1 },
    },
  ]);
  expect(result).toStrictEqual({
    runStatus: 'failed',
    suites: [{ title: 'first' }, { title: 'second' }],
    errors: [{ type: 'global' }],
    stats: { expected: 4, skipped: 0, unexpected: 1, flaky: 0 },
  });
});
