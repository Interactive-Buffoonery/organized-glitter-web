import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const requiredJobs = [
  'scope',
  'static-checks',
  'unit-tests',
  'react-doctor',
  'publication-security',
  'complete-pr',
];

const reusableJobs = new Set(['static-checks', 'unit-tests', 'react-doctor']);

export function evaluateCiResult(needs) {
  if (!needs || typeof needs !== 'object' || Array.isArray(needs)) {
    throw new Error('CI dependency results must be an object.');
  }

  const receiptRun = needs.scope?.outputs?.reused_run;
  const canReuse =
    needs.scope?.result === 'success' &&
    typeof receiptRun === 'string' &&
    /^[1-9][0-9]*$/.test(receiptRun);

  return [...new Set([...requiredJobs, ...Object.keys(needs)])].map(name => {
    const result = needs[name]?.result;
    const reused = canReuse && reusableJobs.has(name) && result === 'skipped';
    return { name, passed: result === 'success' || reused, reused };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const results = evaluateCiResult(JSON.parse(process.env.CI_NEEDS || 'null'));
    const summary = [
      '## CI result',
      '',
      ...results.map(
        ({ name, passed, reused }) =>
          `- ${name}: ${reused ? 'reused from merge queue' : passed ? 'passed' : 'failed or incomplete'}`
      ),
      '',
    ].join('\n');
    process.stdout.write(summary);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
    process.exitCode = results.every(result => result.passed) ? 0 : 1;
  } catch {
    process.stderr.write('Cannot validate CI dependency results.\n');
    process.exitCode = 1;
  }
}
