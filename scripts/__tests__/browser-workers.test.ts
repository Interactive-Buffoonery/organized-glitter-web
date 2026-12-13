import { expect, it } from 'vitest';
import config from '../../playwright.ci.config';
import { smokeGroups, combineSmokeReports } from '../run-local-release-qa.mjs';

it('runs all seeded-account projects together and only independent cases alongside them', () => {
  expect(config.workers).toBe(1);
  const projects = config.projects!;
  const names = projects.map(project => project.name).filter(name => name !== 'setup');
  expect(Object.values(smokeGroups).flat().sort()).toStrictEqual(names.sort());
  for (const project of projects) {
    if (project.name === 'setup') continue;
    if (project.use?.storageState) {
      expect(smokeGroups.shared).toContain(project.name);
      expect(project.dependencies).toStrictEqual(['setup']);
    } else {
      expect(smokeGroups.independent).toContain(project.name);
      expect(project.dependencies ?? []).toStrictEqual([]);
    }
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
