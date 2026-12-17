import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { expect, it } from 'vitest';

it('dispatches full dev CI only after changes since the last successful full run', () => {
  const workflow = parse(readFileSync('.github/workflows/nightly-dev.yml', 'utf8'));
  const [lookup, decide, dispatch] = workflow.jobs.nightly.steps;
  expect(lookup.run).toContain('branch=dev&event=workflow_dispatch&status=success');
  expect(dispatch.if).toBe("steps.plan.outputs.run == 'true'");
  expect(dispatch.run).toContain('gh workflow run ci.yml --ref dev');
  const head = 'a'.repeat(40);
  for (const [previous, expected] of [
    [head, 'false'],
    ['', 'true'],
    ['b'.repeat(40), 'true'],
  ]) {
    const result = spawnSync('bash', ['-e', '-c', decide.run], {
      env: { HEAD_SHA: head, PREVIOUS: previous, GITHUB_OUTPUT: '/dev/stdout' },
      encoding: 'utf8',
    });
    expect(result.stdout.trim()).toBe('run=' + expected);
  }
});
