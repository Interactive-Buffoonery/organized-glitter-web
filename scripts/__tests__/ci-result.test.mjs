import { describe, expect, it } from 'vitest';
import { evaluateCiResult, requiredJobs } from '../ci-result.mjs';

const successfulJobs = () =>
  Object.fromEntries(requiredJobs.map(name => [name, { result: 'success' }]));

describe('authoritative CI result', () => {
  it('does not ignore a failed dependency added to the workflow later', () => {
    const jobs = { ...successfulJobs(), 'additional-check': { result: 'failure' } };
    expect(evaluateCiResult(jobs).every(job => job.passed)).toBe(false);
  });

  it('accepts omitted work only when the scope job proved reuse', () => {
    const jobs = {
      ...successfulJobs(),
      'static-checks': { result: 'skipped' },
      'unit-tests': { result: 'skipped' },
      'react-doctor': { result: 'skipped' },
    };
    expect(evaluateCiResult(jobs).every(job => job.passed)).toBe(false);
    jobs.scope.outputs = { reused_run: '48121389812' };
    expect(evaluateCiResult(jobs).every(job => job.passed)).toBe(true);
    jobs['unit-tests'].result = 'failure';
    expect(evaluateCiResult(jobs).every(job => job.passed)).toBe(false);
    jobs['unit-tests'].result = 'skipped';
    jobs['publication-security'].result = 'skipped';
    expect(evaluateCiResult(jobs).every(job => job.passed)).toBe(false);
    jobs['publication-security'].result = 'success';
    jobs.scope.outputs.reused_run = 'true';
    expect(evaluateCiResult(jobs).every(job => job.passed)).toBe(false);
  });
});
