import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const sha = /^[0-9a-f]{40}$/;
const proofFile = 'ci-merge-group-receipt.json';
const positiveInteger = value => Number.isSafeInteger(value) && value > 0;

export function findReusableRun(runs, { repo, head, base }, readProof) {
  if (!Array.isArray(runs) || !repo || !sha.test(head) || !sha.test(base)) return;

  for (const run of runs) {
    if (
      run?.path !== '.github/workflows/ci.yml' ||
      run.event !== 'merge_group' ||
      run.status !== 'completed' ||
      run.conclusion !== 'success' ||
      run.head_sha !== head ||
      run.head_repository?.full_name !== repo ||
      run.repository?.full_name !== repo ||
      !positiveInteger(run.id) ||
      !positiveInteger(run.run_attempt)
    ) {
      continue;
    }
    try {
      const proof = readProof(run.id, run.run_attempt);
      if (proof?.branch === 'dev' && proof.head === head && proof.base === base) return run.id;
    } catch {
      // A missing or unreadable receipt cannot establish the comparison base.
    }
  }
}

const gh = args =>
  execFileSync('gh', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 10_000,
  });

function downloadProof(repo, id, attempt) {
  const directory = mkdtempSync(join(tmpdir(), 'ci-merge-group-'));
  try {
    gh([
      'run',
      'download',
      String(id),
      '--repo',
      repo,
      '--name',
      `ci-merge-group-receipt-${attempt}`,
      '--dir',
      directory,
    ]);
    return JSON.parse(readFileSync(join(directory, proofFile), 'utf8'));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_REPOSITORY: repo, GITHUB_SHA: head, CI_BASE_SHA: base } = process.env;

  if (process.argv[2] === 'write') {
    if (!sha.test(head) || !sha.test(base)) throw new Error('Missing merge group comparison.');
    writeFileSync(
      join(process.env.RUNNER_TEMP, proofFile),
      JSON.stringify({ branch: 'dev', head, base })
    );
  } else {
    try {
      if (!repo || !sha.test(head) || !sha.test(base)) throw new Error('Missing push comparison.');
      const { workflow_runs: runs } = JSON.parse(
        gh([
          'api',
          '--method',
          'GET',
          `repos/${repo}/actions/workflows/ci.yml/runs`,
          '-f',
          'event=merge_group',
          '-f',
          `head_sha=${head}`,
          '-f',
          'status=success',
          '-F',
          'per_page=5',
        ])
      );
      const id = findReusableRun(runs, { repo, head, base }, (run, attempt) =>
        downloadProof(repo, run, attempt)
      );
      if (id) {
        appendFileSync(process.env.GITHUB_OUTPUT, `reused_run=${id}\n`);
        process.stdout.write(`Reusing merge queue CI run ${id}.\n`);
      } else {
        process.stdout.write('No matching merge queue receipt. Running full CI.\n');
      }
    } catch {
      process.stdout.write('Merge queue evidence could not be read. Running full CI.\n');
    }
  }
}
