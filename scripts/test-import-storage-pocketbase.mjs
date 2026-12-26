import { createHash } from 'node:crypto';
import { JSDOM } from 'jsdom';
import JSZip from 'jszip';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
/** An import can be asked to wait after a big one. Bounded, so a stuck account still fails. */
const patiently = async request => {
  for (let tries = 0; ; tries++) {
    try {
      return await request();
    } catch (error) {
      if (error.status !== 409 || tries === 100) throw error;
      await pause(100);
    }
  }
};

cpSync(path.join(root, 'pb_hooks'), hooksDir, { recursive: true });
// Holds the single database writer, so a real import stays in progress until released.
writeFileSync(
  path.join(hooksDir, 'test_writer.pb.js'),
  `routerAdd('POST', '/test/writer/{step}', e => {
    const store = e.app.store();
    const step = e.request.pathValue('step');
    if (step === 'release') store.set('test_writer', false);
    if (step === 'hold')
      e.app.runInTransaction(() => {
        store.set('test_writer', true);
        for (let i = 0; i < 500 && store.get('test_writer'); i++) sleep(20);
        store.set('test_writer', false);
      });
    return e.json(200, { held: !!store.get('test_writer') });
  });`
);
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
  const marked = await owner.client.collection('kit_colors').update(ownerColor.id, { symbol: '▲' });
  assert.equal(marked.symbol, '▲');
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

  // The web app relies on the server alone to refuse a kit save by another account.
  const beforeForeignSave = await projects.getOne(first.id);
  for (const headers of [{}, { 'X-OG-Expected-Revision': String(beforeForeignSave.revision) }])
    await reject(
      other.client.collection('projects').update(first.id, { title: 'Taken' }, { headers }),
      404
    );
  assert.deepEqual(await projects.getOne(first.id), beforeForeignSave);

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

  const batch = 'a'.repeat(32);
  const upload = (who, source, kind, digest = '0'.repeat(64)) => {
    const form = new FormData();
    const photo = {
      itemId: (kind === 'cover' ? 'cover' : 'note') + '-' + '1'.repeat(64),
      kind,
      date: '2026-01-01',
      title: 'In progress',
    };
    form.set('request', JSON.stringify({ accountId: who.id, batch, source, digest, photo }));
    form.set(
      'photo',
      new Blob(
        [
          Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
            'base64'
          ),
        ],
        { type: 'image/png' }
      ),
      'kit.png'
    );
    return patiently(() => who.client.send('/api/gemsflow/photo', { method: 'POST', body: form }));
  };
  const source = 'kit-' + 'b'.repeat(64);
  const sendOnce = (who, action, data) =>
    who.client.send('/api/gemsflow/' + action, {
      method: 'POST',
      body: {
        request: JSON.stringify({
          accountId: who.id,
          batch,
          source,
          digest: '0'.repeat(64),
          ...data,
        }),
      },
    });
  const send = (...request) => patiently(() => sendOnce(...request));
  const payload = {
    fields: {
      title: 'Evening glow',
      status: 'progress',
      price: 0,
      currency: 'USD',
      company: 'River',
      artist: 'Alex',
      tags: ['Rose', 'rose'],
    },
    timeEntries: [{ minutes: 75 }],
    kitColors: [{ code: '310', catalog: 'DMC' }],
  };
  await reject(send(owner, 'apply', { ...payload, accountId: other.id }), 403);
  const imported = await send(owner, 'apply', payload);
  const createdKit = await projects.getOne(imported.project);
  assert.equal(createdKit.price_has_value, true);
  assert.equal(createdKit.total_minutes, 75);
  assert.equal((await send(owner, 'apply', payload)).outcome, 'already_imported');
  const receipts = owner.client.collection('gemsflow_import_items');
  assert.equal((await receipts.getFullList()).length, 1);
  assert.equal((await other.client.collection('gemsflow_import_items').getFullList()).length, 0);
  await reject(receipts.delete((await receipts.getFullList())[0].id), 403);
  await reject(send(other, 'apply', { ...payload, project: imported.project }), 403);
  assert.equal((await send(other, 'undo', {})).outcome, 'absent');
  assert.equal((await send(owner, 'undo', { batch: 'd'.repeat(32) })).outcome, 'absent');
  assert.equal((await send(owner, 'undo', {})).outcome, 'removed');
  await reject(projects.getOne(imported.project), 404);
  assert.equal((await receipts.getFullList()).length, 0);
  assert.equal((await send(owner, 'undo', {})).outcome, 'absent');

  const preserved = await send(owner, 'apply', payload);
  const session = (
    await entries.getFullList({ filter: 'project = "' + preserved.project + '"' })
  )[0];
  await entries.update(session.id, { note: 'Changed after import' });
  assert.equal((await send(owner, 'undo', {})).outcome, 'kept');
  assert.equal((await entries.getOne(session.id)).note, 'Changed after import');
  const filled = await kit(owner);
  const fill = {
    source: 'kit-' + 'e'.repeat(64),
    project: filled.id,
    ...payload,
    pending: ['cover-' + '1'.repeat(64), 'note-' + '1'.repeat(64)],
  };
  assert.equal((await send(owner, 'apply', fill)).outcome, 'filled');
  await reject(upload(owner, fill.source, 'cover', '1'.repeat(64)), 400);
  assert.equal((await upload(owner, fill.source, 'cover')).outcome, 'uploaded');
  const pending = async () =>
    JSON.parse((await receipts.getFullList()).find(r => r.source === fill.source).pending);
  assert.deepEqual(await pending(), [fill.pending[1]]);
  assert.equal((await upload(owner, fill.source, 'progress')).outcome, 'uploaded');
  assert.deepEqual(await pending(), []);
  assert.equal((await upload(owner, fill.source, 'progress')).outcome, 'already_uploaded');
  const notes = owner.client.collection('progress_notes');
  const notesForKit = () => notes.getFullList({ filter: 'project = "' + filled.id + '"' });
  assert.equal((await notesForKit()).length, 1);
  const after = await projects.getOne(filled.id);
  assert.ok(after.image);
  assert.equal(after.title, filled.title);
  assert.equal(after.total_minutes, 75);
  assert.equal(after.price_has_value, true);
  assert.equal((await send(owner, 'undo', { source: fill.source })).outcome, 'restored');
  const restored = await projects.getOne(filled.id);
  assert.equal(restored.price_has_value, false);
  assert.equal(restored.image, '');
  assert.equal((await notesForKit()).length, 0);
  assert.equal(restored.company, '');
  assert.equal(restored.total_minutes, 0);
  for (const key of ['kit_colors', 'time_entries', 'project_tags'])
    assert.equal(
      (await owner.client.collection(key).getFullList({ filter: 'project = "' + filled.id + '"' }))
        .length,
      0
    );
  const invalid = { ...payload, source: 'kit-' + 'f'.repeat(64), timeEntries: [{ minutes: -1 }] };
  await reject(send(owner, 'apply', invalid), 400);
  assert.equal((await receipts.getFullList()).length, 1);
  // Filling a kit that already has sessions, colors and tags adds no copies.
  const refill = { ...payload, source: 'kit-' + '0'.repeat(64), project: preserved.project };
  assert.equal((await send(owner, 'apply', refill)).outcome, 'filled');
  for (const key of ['kit_colors', 'time_entries', 'project_tags'])
    assert.equal(
      (
        await owner.client
          .collection(key)
          .getFullList({ filter: 'project = "' + preserved.project + '"' })
      ).length,
      1
    );
  assert.equal((await send(owner, 'undo', { source: refill.source })).outcome, 'restored');

  // Kit limits. The largest allowed kit imports; one more of anything does not.
  const collector = await account('kit-limits');
  const many = (count, make) => Array.from({ length: count }, (_, i) => make(i));
  const largest = {
    source: 'kit-' + '1'.repeat(64),
    fields: {
      title: 'Big kit',
      status: 'stash',
      tags: [...many(99, i => 'Tag ' + i), 'Caf\u00e9'],
    },
    kitColors: many(1000, i => ({ code: String(i) })),
    timeEntries: many(1000, () => ({ minutes: 1 })),
    pending: many(100, i => 'note-' + String(i).padStart(64, '0')),
  };
  const tooLarge = {
    kitColors: [...largest.kitColors, { code: 'extra' }],
    timeEntries: [...largest.timeEntries, { minutes: 1 }],
    pending: [...largest.pending, 'note-' + 'f'.repeat(64)],
    fields: { ...largest.fields, tags: [...largest.fields.tags, 'Extra'] },
  };
  for (const [key, value] of Object.entries(tooLarge))
    await reject(
      send(collector, 'apply', { ...payload, source: 'kit-' + '2'.repeat(64), [key]: value }),
      400
    );
  const imports = collector.client.collection('gemsflow_import_items');
  assert.equal((await imports.getFullList()).length, 0);
  const big = await send(collector, 'apply', largest);
  assert.equal(big.outcome, 'created');
  // A big kit pauses its own account and nobody else.
  await reject(sendOnce(collector, 'apply', { ...payload, source: 'kit-' + '3'.repeat(64) }), 409);
  const bystander = await account('kit-bystander');
  assert.equal((await sendOnce(bystander, 'apply', payload)).outcome, 'created');
  // The pause counts colors, sessions, photos and tags together: none after 300, one after 301.
  const steady = await account('kit-pause');
  const mixed = {
    fields: { ...largest.fields, tags: largest.fields.tags.slice(0, 75) },
    kitColors: largest.kitColors.slice(0, 75),
    timeEntries: largest.timeEntries.slice(0, 75),
    pending: largest.pending.slice(0, 75),
  };
  const oneMore = { ...mixed, timeEntries: largest.timeEntries.slice(0, 76) };
  for (const kit of [
    { ...mixed, source: 'kit-' + '1'.repeat(64) },
    { ...oneMore, source: 'kit-' + '2'.repeat(64) },
  ])
    assert.equal((await sendOnce(steady, 'apply', kit)).outcome, 'created');
  await reject(sendOnce(steady, 'apply', { ...payload, source: 'kit-' + '3'.repeat(64) }), 409);
  // Kits imported before the limits existed are still recognized.
  assert.equal(
    (await send(collector, 'apply', { ...largest, ...tooLarge })).outcome,
    'already_imported'
  );
  // Saved receipts keep this fingerprint. If its text changes, their photos and Undo stop working.
  const related = [];
  for (const name of [
    'project_tags',
    'progress_notes',
    'time_entries',
    'kit_colors',
    'randomizer_spins',
  ]) {
    const found = await admin
      .collection(name)
      .getFullList({ filter: 'project = "' + big.project + '"', sort: 'id' });
    related.push(found.map(row => [row.id, row.updated]));
  }
  const { revision, updated } = await admin.collection('projects').getOne(big.project);
  const { state } = await admin
    .collection('gemsflow_import_items')
    .getFirstListItem('project = "' + big.project + '"');
  assert.equal(
    JSON.parse(state).fingerprint,
    createHash('sha256')
      .update(JSON.stringify([revision, updated, related]))
      .digest('hex')
  );
  const tagRows = await collector.client.collection('tags').getFullList();
  assert.equal(tagRows.length, 100);
  const { id: spaced } = tagRows.find(tag => tag.name === 'Tag 5');
  await collector.client.collection('tags').update(spaced, { name: ' Tag 5 ' });
  assert.equal(
    (
      await send(collector, 'apply', {
        ...payload,
        source: 'kit-' + '4'.repeat(64),
        fields: { ...payload.fields, tags: [' tag 5 ', 'CAFE\u0301', 'New', 'new'] },
      })
    ).outcome,
    'created'
  );
  assert.equal((await collector.client.collection('tags').getFullList()).length, 101);
  // Undo follows the same rule, counting the rows it removes: none after a small kit, one after a big one.
  for (const source of ['kit-' + '4'.repeat(64), largest.source])
    assert.equal((await sendOnce(collector, 'undo', { source })).outcome, 'removed');
  await reject(sendOnce(collector, 'apply', { ...payload, source: 'kit-' + '5'.repeat(64) }), 409);
  console.log('Kit limits, earlier imports, tag reuse and the pause passed.');

  // Another session undoes the batch after retry reads history but before upload.
  const { window } = new JSDOM();
  const previousReader = globalThis.FileReader;
  const vite = await createServer({
    configFile: false,
    resolve: { alias: { '@': path.join(root, 'src') } },
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    globalThis.FileReader = window.FileReader;
    const { retryGemsFlowPhotos } = await vite.ssrLoadModule(
      '/src/features/import-export/gemsflow/import.ts'
    );
    const { gemsFlowService } = await vite.ssrLoadModule(
      '/src/services/pocketbase/gemsFlow.service.ts'
    );
    const zip = new JSZip();
    zip.file('cover.jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
    const bytes = await zip.generateAsync({ type: 'nodebuffer' });
    const retryBatch = '9'.repeat(32);
    const photo = {
      itemId: fill.pending[0],
      kitItemId: fill.source,
      kind: 'cover',
      path: 'cover.jpg',
    };
    const identity = { batch: retryBatch, source: fill.source };
    await send(owner, 'apply', {
      ...identity,
      fields: payload.fields,
      pending: [photo.itemId],
      digest: createHash('sha256').update(bytes).digest('hex'),
    });
    let undoOutcome;
    owner.client.beforeSend = async (url, options) => {
      if (url.endsWith('/api/gemsflow/photo')) {
        undoOutcome = (await send(owner, 'undo', identity)).outcome;
      }
      return { url, options };
    };
    const result = await retryGemsFlowPhotos(
      gemsFlowService(owner.client, owner.id),
      retryBatch,
      new window.Blob([bytes]),
      [photo]
    );
    assert.equal(undoOutcome, 'removed');
    assert.deepEqual(result, { uploaded: 0, pending: 0, busy: false });

    // One import request per account. Other accounts wait only for the database.
    const { importGemsFlow, undoGemsFlow } = await vite.ssrLoadModule(
      '/src/features/import-export/gemsflow/import.ts'
    );
    const busy = await account('busy-importer');
    const neighbor = await account('busy-neighbor');
    const kitFrom = digit => ({ ...payload, source: 'kit-' + digit.repeat(64) });
    await send(busy, 'apply', kitFrom('1'));
    const writer = step => admin.send('/test/writer/' + step, { method: 'POST' });
    // Two requests at once: one is told to wait, the other stays in progress until release.
    const occupy = async who => {
      const held = writer('hold');
      held.catch(() => {});
      for (let i = 0; !(await writer('check')).held; i++) {
        assert.ok(i < 250, 'the writer was never held');
        await pause(20);
      }
      const pair = ['2', '3'].map(digit =>
        sendOnce(who, 'apply', kitFrom(digit)).then(
          () => 200,
          error => error.status
        )
      );
      assert.equal(await Promise.race(pair), 409, 'a second request is answered right away');
      return async () => {
        await writer('release');
        await held;
        assert.deepEqual((await Promise.all(pair)).sort(), [200, 409]);
      };
    };
    const release = await occupy(busy);
    const beside = sendOnce(neighbor, 'apply', kitFrom('2'));
    // Awaited below. If a check fails first, report that check and not the shutdown.
    beside.catch(() => {});

    // Out of patience: the rest of the import stops and is not counted as failed.
    const impatient = gemsFlowService(busy.client, busy.id, 0);
    const kits = ['4', '5'].map(digit => ({
      ...payload.fields,
      itemId: 'kit-' + digit.repeat(64),
    }));
    const lists = ['4', '5'].map(digit => ({
      itemId: 'custom-color-' + digit.repeat(64),
      code: 'R' + digit,
      name: 'Rose',
      hex: '#CC0011',
    }));
    for (const plan of [{ create: kits }, { create: [], lists }]) {
      const stopped = await importGemsFlow(
        impatient,
        { fill: [], related: new Map(), ...plan },
        new window.Blob([bytes])
      );
      assert.deepEqual(
        [stopped.busy, stopped.failed, stopped.listFailed, stopped.notImported],
        [true, 0, 0, 2]
      );
    }
    const undoing = await undoGemsFlow(impatient, batch);
    assert.deepEqual([undoing.busy, undoing.failed], [true, 0]);

    const toldToWait = new Promise(resolve => {
      busy.client.afterSend = (response, data) => {
        if (response.status === 409) resolve();
        return data;
      };
    });
    const retried = gemsFlowService(busy.client, busy.id).apply({
      ...kitFrom('6'),
      batch,
      digest: '0'.repeat(64),
      pending: [],
    });
    await Promise.race([
      toldToWait,
      retried.then(() => assert.fail('the import did not wait')),
      pause(5000).then(() => assert.fail('the import was never told to wait')),
    ]);
    await release();
    assert.equal(await retried, 'created');
    assert.equal((await beside).outcome, 'created');
    // A failed import frees its account.
    await reject(send(busy, 'apply', { ...invalid, source: 'kit-' + '7'.repeat(64) }), 400);
    assert.equal((await send(busy, 'apply', kitFrom('8'))).outcome, 'created');

    // A kit saves, then its photo is told to wait. The photo stays ready for Retry photos.
    const late = await account('late-photo');
    const hurried = gemsFlowService(late.client, late.id, 0);
    const latePhoto = { ...photo, kitItemId: 'kit-' + '9'.repeat(64) };
    let releaseLate;
    late.client.beforeSend = async (url, options) => {
      if (url.endsWith('/api/gemsflow/photo') && !releaseLate) releaseLate = await occupy(late);
      return { url, options };
    };
    const partial = await importGemsFlow(
      hurried,
      {
        create: [{ ...payload.fields, itemId: latePhoto.kitItemId }],
        fill: [],
        related: new Map([
          [latePhoto.kitItemId, { photos: [latePhoto], timeEntries: [], kitColors: [] }],
        ]),
      },
      new window.Blob([bytes])
    );
    assert.deepEqual(
      [partial.created, partial.busy, partial.notImported, partial.pending],
      [1, true, 0, 1]
    );
    const retry = service =>
      retryGemsFlowPhotos(service, partial.batch, new window.Blob([bytes]), [latePhoto]);
    assert.deepEqual(await retry(hurried), { uploaded: 0, pending: 1, busy: true });
    await releaseLate();
    assert.deepEqual(await retry(gemsFlowService(late.client, late.id)), {
      uploaded: 1,
      pending: 0,
      busy: false,
    });
    console.log('One import per account, waiting, giving up and release passed.');
  } finally {
    owner.client.beforeSend = null;
    globalThis.FileReader = previousReader;
    window.close();
    await vite.close();
  }
  console.log('GemsFlow import, ownership, repeated requests, rollback and undo passed.');

  const stock = {
    source: 'stock-' + 'a'.repeat(64),
    fields: {
      catalog: 'DMC',
      code: '321',
      round: 0.5,
      square: 2,
      special: 3,
      crystalRound: 4,
      crystalSquare: 5,
      crystalSpecial: 6,
    },
  };
  const custom = {
    source: 'custom-color-' + 'c'.repeat(64),
    fields: { code: 'R1', name: 'Rose', hex: '#CC0011' },
  };
  const spareRows = owner.client.collection('spare_drills');
  const colorRows = owner.client.collection('custom_colors');
  for (const [item, collection, code] of [
    [stock, spareRows, ' 310 '],
    [custom, colorRows, ' glow-1 '],
  ]) {
    assert.equal(
      (await send(owner, 'apply', { ...item, fields: { ...item.fields, code, catalog: ' dmc ' } }))
        .outcome,
      'already_imported'
    );
    assert.equal((await send(owner, 'apply', item)).outcome, 'created');
    assert.equal(
      (await send(owner, 'apply', { ...item, batch: 'a'.repeat(32) })).outcome,
      'already_imported'
    );
    assert.equal((await send(other, 'undo', item)).outcome, 'absent');
    assert.equal((await send(owner, 'undo', { ...item, batch: 'd'.repeat(32) })).outcome, 'absent');
    const row = await collection.getFirstListItem('code = "' + item.fields.code + '"');
    if (item === stock)
      assert.deepEqual(
        [
          row.round,
          row.square,
          row.special,
          row.crystal_round,
          row.crystal_square,
          row.crystal_special,
        ],
        [0.5, 2, 3, 4, 5, 6]
      );
    else assert.equal(row.hex, '#CC0011');
    assert.equal((await send(owner, 'undo', item)).outcome, 'removed');
    await reject(collection.getOne(row.id), 404);
    assert.equal((await send(owner, 'apply', item)).outcome, 'created');
    const saved = await collection.getFirstListItem('code = "' + item.fields.code + '"');
    await collection.update(saved.id, { name: 'Edited' });
    assert.equal((await send(owner, 'undo', item)).outcome, 'kept');
    assert.equal((await collection.getOne(saved.id)).name, 'Edited');
    await collection.delete(saved.id);
    assert.equal((await send(owner, 'undo', item)).outcome, 'absent');
  }
  await reject(send(owner, 'apply', { ...stock, fields: { ...stock.fields, round: -1 } }), 400);
  assert.equal((await receipts.getFullList()).length, 1);
  console.log('List import, duplicates, ownership, fractional stock, edits and Undo passed.');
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
