import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, mkdtempDisposableSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';

import { checkObjectStream, checkPublicationFiles } from '../check-publication-files.mjs';
import { historyLogOpts } from '../run-publication-validation.mjs';

const sqlite = 'SQLite format 3\0 synthetic database';
const commit = (branch, change) =>
  `commit refs/heads/${branch}\ncommitter Example <example@example.com> 0 +0000\ndata 0\n${change}\n`;
const add = (name, content) =>
  `M 100644 inline ${name}\ndata ${Buffer.byteLength(content)}\n${content}\n`;

const createRepository = history => {
  const directory = mkdtempDisposableSync(join(tmpdir(), 'publication-files-'));
  onTestFinished(() => directory.remove());
  const git = (args, input) => execFileSync('git', args, { cwd: directory.path, input });
  git(['init', '--quiet', '--initial-branch=main']);
  git(['fast-import', '--quiet'], history);
  return { path: directory.path, git };
};

const hashObject = (git, content) =>
  git(['hash-object', '-w', '--stdin'], content).toString().trim();

it.each([
  ['deleted in a later commit', commit('main', add('notes', sqlite)) + commit('main', 'D notes')],
  [
    'only on another branch',
    commit('other', add('notes', sqlite)) + commit('main', add('notes', 'text')),
  ],
])('finds a database %s', async (_, history) => {
  const { path, git } = createRepository(history);

  await expect(checkPublicationFiles(path)).rejects.toThrow(
    `SQLite database in Git history: ${hashObject(git, sqlite)}`
  );
});

it('checks history larger than 256 MiB', async () => {
  const { path, git } = createRepository('');
  const large = join(path, 'large');
  writeFileSync(large, '');
  truncateSync(large, 257 * 1024 * 1024);
  const id = git(['hash-object', '-w', large]).toString().trim();
  git(['fast-import', '--quiet'], commit('main', `M 100644 ${id} large`));

  await expect(checkPublicationFiles(path)).resolves.toBeUndefined();
}, 30_000);

it('fails when Git cannot read an object', async () => {
  const { path, git } = createRepository('');
  const id = hashObject(git, randomBytes(300_000));
  git(['fast-import', '--quiet'], commit('main', `M 100644 ${id} damaged`));
  const object = join(path, '.git', 'objects', id.slice(0, 2), id.slice(2));
  chmodSync(object, 0o600);
  truncateSync(object, 200_000);

  await expect(checkPublicationFiles(path)).rejects.toThrow(
    'Cannot inspect Git objects for publication.'
  );
});

it('finds a database when its header arrives in pieces', async () => {
  const { git } = createRepository('');
  const ids = ['text', sqlite].map(content => hashObject(git, content));
  const output = git(['cat-file', '--batch'], ids.join('\n'));

  await expect(
    checkObjectStream(
      [...output].map(byte => Buffer.of(byte)),
      2
    )
  ).rejects.toThrow(`SQLite database in Git history: ${ids[1]}`);
});

it('fails when Git returns fewer objects than requested', async () => {
  const { git } = createRepository('');
  const output = git(['cat-file', '--batch'], hashObject(git, 'text'));

  await expect(checkObjectStream([output], 2)).rejects.toThrow(
    'Cannot inspect Git objects for publication.'
  );
});

it('scans every publishable commit but not private T3 checkpoints', () => {
  const { git } = createRepository(
    ['main', 'other', 'tagged', 'remote', 'detached', 'checkpoint']
      .map(name => commit(name, add(name, name)))
      .join('')
  );
  git(['tag', 'v1', 'tagged']);
  git(['update-ref', 'refs/remotes/origin/remote', 'remote']);
  git(['update-ref', 'refs/t3/orchestration-v2/checkpoint', 'checkpoint']);
  git(['checkout', '--quiet', '--detach', 'detached']);
  git(['branch', '--quiet', '-D', 'tagged', 'remote', 'detached', 'checkpoint']);

  const files = git(['log', '--format=', '--name-only', ...historyLogOpts().split(' ')])
    .toString()
    .trim()
    .split('\n');

  expect(files.sort()).toEqual(['detached', 'main', 'other', 'remote', 'tagged']);
});
