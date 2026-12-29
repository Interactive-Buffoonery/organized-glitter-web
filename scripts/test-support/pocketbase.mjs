import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import PocketBase from 'pocketbase';
import { hasExited } from '../pocketbase-process.mjs';

export function setupSuperuser(binary, adminEmail, password, dataDir) {
  const setup = spawnSync(
    binary,
    ['superuser', 'upsert', adminEmail, password, `--dir=${dataDir}`],
    {
      encoding: 'utf8',
    }
  );
  assert.equal(setup.status, 0, setup.stderr);
}

export const serveArgs = (port, dataDir, hooksDir, migrationsDir) => [
  'serve',
  `--http=127.0.0.1:${port}`,
  `--dir=${dataDir}`,
  `--hooksDir=${hooksDir}`,
  `--migrationsDir=${migrationsDir}`,
];

export const accountFactory = (admin, url, password) => async username => {
  const user = await admin.collection('users').create({
    email: `${username}@example.test`,
    username,
    password,
    passwordConfirm: password,
    verified: true,
  });
  const client = new PocketBase(url);
  client.autoCancellation(false);
  await client.collection('users').authWithPassword(user.email, password);
  return { user, id: user.id, client };
};

export async function loginWhenReady(admin, server, output, email, password, options = {}) {
  const attempts = options.attempts ?? 100;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (hasExited(server)) throw new Error(`PocketBase stopped: ${output()}`);
    try {
      await admin.health.check();
    } catch {
      await new Promise(resolve => setTimeout(resolve, 50));
      continue;
    }
    await admin.collection('_superusers').authWithPassword(email, password);
    return;
  }

  const timeoutMessage = options.timeoutMessage ?? 'PocketBase did not become ready';
  throw new Error(`${timeoutMessage}: ${output()}`);
}
