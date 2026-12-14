import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import PocketBase from 'pocketbase';
import { installPocketBase } from './install-pocketbase.mjs';

const root = process.cwd();
mkdirSync(path.join(root, '.tmp'), { recursive: true });
const directory = mkdtempSync(path.join(root, '.tmp/import-storage-pb-'));
const dataDir = path.join(directory, 'data');
const hooksDir = path.join(directory, 'hooks');
const password = 'import-storage-password-123';
const adminEmail = 'import-storage-admin@example.test';
const schema = JSON.parse(readFileSync('docs/pocketbase/collections.schema.json', 'utf8'));
const binary = await installPocketBase({
  destination: path.join(root, '.tmp/test-tools/pocketbase'),
});
const reject = (promise, status) =>
  assert.rejects(promise, error => error.status === status, `expected ${status}`);

cpSync(path.join(root, 'pb_hooks'), hooksDir, { recursive: true });
const socket = net.createServer();
await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
const port = socket.address().port;
await new Promise(resolve => socket.close(resolve));
const setup = spawnSync(binary, ['superuser', 'upsert', adminEmail, password, `--dir=${dataDir}`], {
  encoding: 'utf8',
});
assert.equal(setup.status, 0, setup.stderr);
let output = '';
const server = spawn(
  binary,
  [
    'serve',
    `--http=127.0.0.1:${port}`,
    `--dir=${dataDir}`,
    `--hooksDir=${hooksDir}`,
    `--migrationsDir=${path.join(directory, 'migrations')}`,
  ],
  {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, POSTHOG_PROJECT_KEY: '' },
  }
);
server.stdout.on('data', chunk => (output += chunk.toString()));
server.stderr.on('data', chunk => (output += chunk.toString()));
const url = `http://127.0.0.1:${port}`;
const admin = new PocketBase(url);
admin.autoCancellation(false);

try {
  for (let i = 0; ; i++) {
    if (server.exitCode !== null || i > 100) throw new Error(`PocketBase stopped: ${output}`);
    try {
      await admin.health.check();
      break;
    } catch {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }
  await admin.collection('_superusers').authWithPassword(adminEmail, password);
  await admin.collections.import(schema, false);

  const account = async username => {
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
    return { id: user.id, client };
  };
  const owner = await account('storage-owner');
  const other = await account('storage-other');
  const kit = who =>
    admin.collection('projects').create({
      user: who.id,
      title: 'Invented sunset kit',
      status: 'progress',
      kit_category: 'full',
    });
  const total = async project =>
    (await admin.collection('projects').getOne(project.id)).total_minutes;

  const amounts = ['price', 'shipping_cost', 'tax', 'total_paid'];
  const freeKit = await kit(owner);
  const flags = amounts.map(name => name + '_has_value');
  const projects = owner.client.collection('projects');
  await projects.update(freeKit.id, Object.fromEntries(flags.map(flag => [flag, true])));
  const saved = await projects.getOne(freeKit.id);
  for (const flag of flags) {
    assert.equal(freeKit[flag], false, 'a blank amount stays unset');
    assert.equal(saved[flag], true, 'an explicit zero survives a round trip');
  }

  // total_minutes: undated and finished entries count; a running timer does not.
  const first = await kit(owner);
  const second = await kit(owner);
  const entries = owner.client.collection('time_entries');
  const undated = await entries.create({
    user: owner.id,
    project: first.id,
    minutes: 30,
  });
  const dated = await entries.create({
    user: owner.id,
    project: first.id,
    started_at: '2026-01-02 10:00:00.000Z',
    ended_at: '2026-01-02 10:45:00.000Z',
    minutes: 45,
  });
  const running = await entries.create({
    user: owner.id,
    project: first.id,
    started_at: '2026-01-03 09:00:00.000Z',
    minutes: 10,
  });
  assert.equal(await total(first), 75, 'running timer is skipped');
  assert.equal(
    (await admin.collection('projects').getOne(first.id)).revision,
    first.revision,
    'derived total does not bump revision'
  );
  await entries.update(running.id, { ended_at: '2026-01-03 09:10:00.000Z' });
  assert.equal(await total(first), 85, 'stopped timer counts');
  await entries.update(dated.id, { project: second.id });
  assert.equal(await total(first), 40, 'move leaves the old project');
  assert.equal(await total(second), 45, 'move reaches the new project');
  await entries.delete(undated.id);
  assert.equal(await total(first), 10, 'delete subtracts');
  await owner.client.collection('projects').update(first.id, { total_minutes: 999 });
  assert.equal(await total(first), 10, 'clients cannot overwrite the total');

  // Owner only, and the parent project must belong to the same user.
  const ownerColor = await owner.client.collection('kit_colors').create({
    user: owner.id,
    project: first.id,
    catalog: 'DMC',
    code: '310',
    drill_type: 'square',
    bags_required: 1.5,
  });
  const ownerSpare = await owner.client.collection('spare_drills').create({
    user: owner.id,
    catalog: 'DMC',
    code: '310',
    round: 12.5,
    crystal_square: 0.25,
  });
  assert.equal(ownerSpare.round, 12.5, 'decimal spare stock is kept');
  assert.equal(ownerSpare.crystal_square, 0.25);
  const ownerCustom = await owner.client.collection('custom_colors').create({
    user: owner.id,
    code: 'GLOW-1',
    hex: '#A1B2C3',
  });
  const otherKit = await kit(other);
  const records = {
    time_entries: [dated, { user: other.id, project: first.id, minutes: 5 }],
    kit_colors: [ownerColor, { user: other.id, project: first.id, catalog: 'DMC', code: '1' }],
    spare_drills: [ownerSpare, { user: owner.id, catalog: 'DMC', code: '2' }],
    custom_colors: [ownerCustom, { user: owner.id, code: 'GLOW-2' }],
  };
  for (const [name, [record, foreignCreate]] of Object.entries(records)) {
    const collection = other.client.collection(name);
    assert.equal((await collection.getFullList()).length, 0, `${name} list is owner only`);
    await reject(collection.getOne(record.id), 404);
    await reject(collection.create(foreignCreate), 400);
    await reject(collection.update(record.id, { user: other.id }), 404);
    await reject(collection.delete(record.id), 404);
  }
  await reject(entries.update(dated.id, { project: otherKit.id }), 404);
  await reject(
    owner.client.collection('kit_colors').create({
      user: owner.id,
      project: otherKit.id,
      catalog: 'DMC',
      code: '3',
    }),
    400
  );

  // Unique indexes reject duplicates.
  await reject(
    owner.client.collection('kit_colors').create({
      user: owner.id,
      project: first.id,
      catalog: 'DMC',
      code: '310',
      drill_type: 'square',
    }),
    400
  );
  await owner.client.collection('kit_colors').create({
    user: owner.id,
    project: first.id,
    catalog: 'DMC',
    code: '310',
    drill_type: 'round',
  });
  await reject(
    owner.client.collection('spare_drills').create({ user: owner.id, catalog: 'DMC', code: '310' }),
    400
  );
  await reject(
    owner.client.collection('custom_colors').create({ user: owner.id, code: 'GLOW-1' }),
    400
  );
  await other.client.collection('custom_colors').create({ user: other.id, code: 'GLOW-1' });

  console.log('Import storage PocketBase tests passed.');
} catch (error) {
  console.error(output);
  throw error;
} finally {
  if (server.exitCode === null) {
    await new Promise(resolve => {
      server.once('exit', resolve);
      server.kill('SIGTERM');
    });
  }
}
