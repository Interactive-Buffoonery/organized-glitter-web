// Boots the pinned PocketBase binary with the real hooks and a loopback
// capture server. Pins how 0.43 surfaces a crashing record hook (400 with no
// field data) and that the record request hooks report it exactly once, without
// user data.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import net from 'node:net';
import path from 'node:path';
import PocketBase from 'pocketbase';
import { installPocketBase, POCKETBASE_VERSION } from './install-pocketbase.mjs';

const root = process.cwd();
mkdirSync(path.join(root, '.tmp'), { recursive: true });
const directory = mkdtempSync(path.join(root, '.tmp/server-failures-pb-'));
const password = 'server-failures-password-123';
const adminEmail = 'server-failures-admin@example.test';
const crashTitle = 'Crash this private kit title';
const rejectTitle = 'Reject this private kit title';
const guardCrashTitle = 'Guard crash private kit title';
const schema = JSON.parse(readFileSync('docs/pocketbase/collections.schema.json', 'utf8'));
const binary = await installPocketBase({
  destination: path.join(root, '.tmp/test-tools/pocketbase'),
});

const dataDir = path.join(directory, 'data');
const hooksDir = path.join(directory, 'hooks');
mkdirSync(path.join(directory, 'migrations'), { recursive: true });
cpSync(path.join(root, 'pb_hooks'), hooksDir, { recursive: true });
// Mirrors the 0.43 incident: a project hook reading a removed event field.
// The update hook throws a plain Error, and the request hook crashes before
// e.next(), which only the observer bound ahead of it can see.
writeFileSync(
  path.join(hooksDir, 'zz_forced_failure.pb.js'),
  `require(\`\${__hooks}/record_request_observer.js\`);
onRecordCreateRequest(e => {
  if (e.record.getString('title') === ${JSON.stringify(guardCrashTitle)}) throw new Error('guard failed');
  e.next();
}, 'projects');
onRecordCreate(e => {
  const title = e.record.getString('title');
  if (title === ${JSON.stringify(crashTitle)}) e.removedContext.value('x');
  if (title === ${JSON.stringify(rejectTitle)}) throw new BadRequestError('Choose another title.');
  e.next();
}, 'projects');
onRecordUpdate(e => {
  if (e.record.getString('title') === ${JSON.stringify(crashTitle)}) throw new Error('save failed');
  e.next();
}, 'projects');
`
);
const setup = spawnSync(binary, ['superuser', 'upsert', adminEmail, password, `--dir=${dataDir}`], {
  encoding: 'utf8',
});
assert.equal(setup.status, 0, setup.stderr);

const captured = [];
const capture = createServer((request, response) => {
  let body = '';
  request.on('data', chunk => (body += chunk));
  request.on('end', () => {
    captured.push({ method: request.method, url: request.url, body });
    response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"status":"Ok"}');
  });
});
await new Promise(resolve => capture.listen(0, '127.0.0.1', resolve));

const socket = net.createServer();
await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
const port = socket.address().port;
await new Promise(resolve => socket.close(resolve));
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
    env: {
      ...process.env,
      POSTHOG_PROJECT_KEY: 'phc_disposable_public_key',
      POSTHOG_HOST: `http://127.0.0.1:${capture.address().port}`,
      POSTHOG_ENVIRONMENT: 'local',
    },
  }
);
server.stdout.on('data', chunk => (output += chunk.toString()));
server.stderr.on('data', chunk => (output += chunk.toString()));
const url = `http://127.0.0.1:${port}`;
const settle = () => new Promise(resolve => setTimeout(resolve, 250));

try {
  const admin = new PocketBase(url);
  admin.autoCancellation(false);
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

  const user = await admin.collection('users').create({
    email: 'server-failures-owner@example.test',
    username: 'serverfailuresowner',
    password,
    passwordConfirm: password,
    verified: true,
  });
  const stranger = await admin.collection('users').create({
    email: 'server-failures-stranger@example.test',
    username: 'serverfailuresstranger',
    password,
    passwordConfirm: password,
    verified: true,
  });
  const client = new PocketBase(url);
  client.autoCancellation(false);
  await client.collection('users').authWithPassword(user.email, password);
  const projects = client.collection('projects');
  const project = title => ({ user: user.id, title, status: 'wishlist', kit_category: 'full' });
  captured.length = 0;

  const saved = await projects.create(project('Ordinary kit'));
  await assert.rejects(projects.create(project(rejectTitle)), error => {
    assert.equal(error.status, 400);
    assert.equal(error.response.message, 'Choose another title.');
    return true;
  });
  await assert.rejects(projects.create({ ...project('Bad status'), status: 'nope' }), error => {
    assert.equal(error.status, 400);
    assert.ok(error.response.data.status, 'validation failures carry field data');
    return true;
  });
  await assert.rejects(projects.create({ ...project('Not mine'), user: stranger.id }), error => {
    assert.equal(error.status, 400);
    return true;
  });
  await settle();
  assert.deepEqual(
    captured,
    [],
    'successes, hook rejections, validation and create-rule denials stay unreported'
  );

  const create = 'POST /api/collections/{collection}/records';
  const update = 'PATCH /api/collections/{collection}/records/{id}';
  const crashes = [
    [
      'create hook TypeError',
      () => projects.create(project(crashTitle)),
      create,
      'Failed to create record.',
      'TypeError',
    ],
    [
      'update hook Error',
      () => projects.update(saved.id, { title: crashTitle }),
      update,
      'Failed to update record.',
      'Error',
    ],
    [
      'request guard Error',
      () => projects.create(project(guardCrashTitle)),
      create,
      'Something went wrong while processing your request.',
      'Error',
    ],
  ];
  for (const [label, attempt, route, message, errorClass] of crashes) {
    captured.length = 0;
    await assert.rejects(attempt(), error => {
      assert.equal(error.status, 400, `PocketBase ${POCKETBASE_VERSION} status for a ${label}`);
      assert.equal(error.response.message, message);
      assert.deepEqual(error.response.data, {});
      return true;
    });
    await settle();
    assert.equal(captured.length, 1, `exactly one report for a ${label}`);
    const [report] = captured;
    assert.equal(report.method, 'POST');
    assert.equal(report.url, '/i/v0/e/');
    assert.deepEqual(JSON.parse(report.body), {
      api_key: 'phc_disposable_public_key',
      event: 'server_request_failed',
      distinct_id: 'server',
      properties: {
        route,
        collection: 'projects',
        status: 400,
        error_class: errorClass,
        environment: 'local',
        $process_person_profile: false,
        $geoip_disable: true,
      },
    });
    console.log(`${label}: one server_request_failed report without user data`);
  }
} finally {
  if (server.exitCode === null) {
    await new Promise(resolve => {
      server.once('exit', resolve);
      server.kill('SIGTERM');
    });
  }
  await new Promise(resolve => capture.close(resolve));
}
