import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';

const sqliteHeader = Buffer.from('SQLite format 3\0');
const unreadableObjects = 'Cannot inspect Git objects for publication.';

const publicEnvironmentExamples = new Set(['.env.example', 'config/official-site.env.example']);

export function isPrivateRuntimePath(path) {
  if (publicEnvironmentExamples.has(path)) return false;
  return (
    /(^|\/)(pb_data|local-pb-db|backups?|apple-auth-private|\.auth)(\/|$)/i.test(path) ||
    /(^|\/)\.env(?:\.|$)/i.test(path) ||
    /\.(env|p8|pem|key|db|sqlite|sqlite3|dump)(?:[.-].*)?$/i.test(path)
  );
}

/** Scans `git cat-file --batch` output as it arrives, so history size does not affect memory. */
export async function checkObjectStream(chunks, expectedCount) {
  let buffer = Buffer.alloc(0);
  // Start of the next object. Points past the buffer while skipping a large object.
  let offset = 0;
  let count = 0;
  for await (const chunk of chunks) {
    if (offset < buffer.length) {
      buffer = Buffer.concat([buffer.subarray(offset), chunk]);
      offset = 0;
    } else {
      offset -= buffer.length;
      buffer = chunk;
    }
    while (offset < buffer.length) {
      const end = buffer.indexOf(10, offset);
      if (end < 0) break;
      const [id, type, sizeText] = buffer.subarray(offset, end).toString().split(' ');
      const size = Number(sizeText);
      if (!Number.isSafeInteger(size) || size < 0) throw new Error(unreadableObjects);
      const header = buffer.subarray(end + 1, end + 1 + sqliteHeader.length);
      if (header.length < Math.min(size, sqliteHeader.length)) break;
      if (type === 'blob' && header.equals(sqliteHeader)) {
        throw new Error(`SQLite database in Git history: ${id}`);
      }
      offset = end + size + 2;
      count += 1;
    }
  }
  if (offset !== buffer.length || count !== expectedCount) throw new Error(unreadableObjects);
}

export async function checkPublicationFiles(directory = '.') {
  const git = (...args) =>
    execFileSync('git', args, { cwd: directory, maxBuffer: 256 * 1024 * 1024 });
  if (git('rev-parse', '--is-shallow-repository').toString().trim() !== 'false') {
    throw new Error('Publication checks require complete Git history.');
  }
  const paths = new Set([
    ...git('ls-files', '-z').toString().split('\0'),
    ...git('log', '--all', '--format=', '--name-only', '-z').toString().split('\0'),
  ]);
  const blocked = [...paths].filter(isPrivateRuntimePath);
  if (blocked.length) throw new Error(`Private runtime files in Git: ${blocked.join(', ')}`);

  const objects = git('rev-list', '--objects', '--all', '--no-object-names');
  const child = spawn('git', ['cat-file', '--batch'], {
    cwd: directory,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  // If Git exits early, its exit code and missing output report the failure.
  child.stdin.on('error', () => {});
  child.stdin.end(objects);
  const [[exitCode]] = await Promise.all([
    once(child, 'close'),
    checkObjectStream(child.stdout, objects.toString().split('\n').length - 1),
  ]);
  if (exitCode !== 0) throw new Error(unreadableObjects);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await checkPublicationFiles(process.argv[2]);
    process.stdout.write('Publication file and database checks passed.\n');
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
