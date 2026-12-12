import { describe, expect, it, vi } from 'vitest';
import { findReusableRun } from '../ci-merge-group-proof.mjs';

const repo = 'Interactive-Buffoonery/organized-glitter-web';
const head = 'a'.repeat(40);
const base = 'b'.repeat(40);
const comparison = { repo, head, base };
const proof = { branch: 'dev', head, base };
const trusted = {
  id: 42,
  run_attempt: 2,
  path: '.github/workflows/ci.yml',
  event: 'merge_group',
  status: 'completed',
  conclusion: 'success',
  head_sha: head,
  head_repository: { full_name: repo },
  repository: { full_name: repo },
};

describe('merge queue validation reuse', () => {
  it('reuses the successful CI run for the same head and comparison base', () => {
    const readProof = vi.fn(() => proof);
    expect(findReusableRun([trusted], comparison, readProof)).toBe(42);
    expect(readProof).toHaveBeenCalledWith(42, 2);
  });

  it('ignores runs from any other source or outcome', () => {
    const readProof = vi.fn(() => proof);
    const different = {
      path: '.github/workflows/another.yml',
      event: 'pull_request',
      status: 'in_progress',
      conclusion: 'failure',
      head_sha: base,
      head_repository: { full_name: 'fork/repo' },
      repository: { full_name: 'fork/repo' },
      id: '42',
      run_attempt: 0,
    };
    for (const [key, value] of Object.entries(different)) {
      expect(
        findReusableRun([{ ...trusted, [key]: value }], comparison, readProof)
      ).toBeUndefined();
    }
    expect(readProof).not.toHaveBeenCalled();
  });

  it('falls back if the receipt is missing, malformed, or for another comparison', () => {
    for (const receipt of [
      null,
      {},
      { ...proof, base: head },
      { ...proof, head: base },
      { ...proof, branch: 'main' },
    ]) {
      expect(findReusableRun([trusted], comparison, () => receipt)).toBeUndefined();
    }
    expect(
      findReusableRun([trusted], comparison, () => {
        throw new Error('expired artifact');
      })
    ).toBeUndefined();
    expect(findReusableRun(null, comparison, () => proof)).toBeUndefined();
    expect(findReusableRun([trusted], { ...comparison, base: 'bad' }, () => proof)).toBeUndefined();
  });
});
