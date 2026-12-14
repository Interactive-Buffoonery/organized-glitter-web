import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { parseArgs } from '../run-local-validation.mjs';
import { assertManagedTestIds } from '../run-local-release-qa.mjs';
import ids from '../managed-browser-inventory.json';

it('schedules both smoke groups in the required CI matrix', () => {
  // The workflow defines which jobs GitHub must run before merge.
  const { jobs } = parse(readFileSync('.github/workflows/ci.yml', 'utf8'));
  const phases = jobs['validation-phase'].strategy.matrix.phase;
  expect(phases.filter(name => name.startsWith('browser-smoke-')).sort()).toStrictEqual([
    'browser-smoke-chromium',
    'browser-smoke-webkit',
  ]);
  for (const group of ['chromium', 'webkit']) {
    const args = parseArgs(['--profile=ci', '--base=dev', `--phase=browser-smoke-${group}`]);
    expect(args.phase).toBe('browser-smoke');
    expect(args.smokeGroup).toBe(group);
  }
});

it('requires every assigned test including the correct login in each smoke report', () => {
  for (const group of ['chromium', 'webkit']) {
    const assigned = ids.filter(id =>
      id.startsWith('[setup]') ? group === 'chromium' : id.split(']')[0].includes(group)
    );
    assertManagedTestIds(assigned, group, 'report');
    const login = assigned.find(id => id.startsWith('[setup'));
    expect(() =>
      assertManagedTestIds(
        assigned.filter(id => id !== login),
        group,
        'report'
      )
    ).toThrow(`missing: ${login}`);
  }
});
