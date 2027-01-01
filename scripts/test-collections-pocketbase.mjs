import { collectionTitleFilter } from '../src/services/pocketbase/collectionTitleFilter.ts';
import { serveArgs } from './test-support/pocketbase.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { getFreePort } from './loopback-port.mjs';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import PocketBase from 'pocketbase';
import { upsertLocalPocketBaseSuperuser } from './upsert-local-pocketbase-superuser.mjs';
import { installPocketBase } from './install-pocketbase.mjs';

const root = process.cwd();
mkdirSync(path.join(root, '.tmp'), { recursive: true });
const directory = mkdtempSync(path.join(root, '.tmp/collections-pb-'));
const dataDir = path.join(directory, 'pb_data');
const migrationsDir = path.join(directory, 'migrations');
mkdirSync(migrationsDir);
const schema = JSON.parse(readFileSync('docs/pocketbase/collections.schema.json', 'utf8'));
const binary = await installPocketBase({
  destination: path.join(directory, 'pocketbase'),
});
const password = randomUUID();
const adminEmail = 'collections-admin@example.test';
upsertLocalPocketBaseSuperuser({
  pocketbaseBinary: binary,
  localDir: directory,
  email: adminEmail,
  password,
});

const port = await getFreePort();
const url = `http://127.0.0.1:${port}`;
const newClient = () => {
  const client = new PocketBase(url);
  client.autoCancellation(false);
  return client;
};
async function serve() {
  const server = spawn(
    binary,
    serveArgs(port, dataDir, path.join(root, 'pb_hooks'), migrationsDir),
    { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, POSTHOG_PROJECT_KEY: '' } }
  );
  let output = '';
  server.stdout.on('data', chunk => (output += chunk));
  server.stderr.on('data', chunk => (output += chunk));
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) break;
    try {
      await newClient().health.check();
      return server;
    } catch {
      await delay(50);
    }
  }
  await stop(server);
  throw new Error(`PocketBase failed to start: ${output}`);
}
async function stop(server) {
  if (server.exitCode !== null || server.signalCode !== null) return;
  const stopped = once(server, 'exit');
  server.kill('SIGTERM');
  await stopped;
}

const parentName = 'craft_collections';
const projectJoin = 'craft_collection_projects';
const pageJoin = 'craft_collection_pages';
const collectionNames = [parentName, projectJoin, pageJoin, 'coloring_page_tags'];
const summary = (client, query) => client.send('/api/og/collections', { query });
const reject = (promise, status) =>
  assert.rejects(promise, error => error.status === status, `expected HTTP ${status}`);

const admin = newClient();
let server = await serve();
try {
  const preflight = await fetch(`${url}/api/collections/projects/records`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://app.example.test',
      'Access-Control-Request-Method': 'PATCH',
      'Access-Control-Request-Headers': 'authorization,content-type',
    },
  });
  assert.deepEqual(
    ['max-age', 'allow-origin', 'allow-methods', 'allow-headers'].map(name =>
      preflight.headers.get(`access-control-${name}`)
    ),
    ['7200', '*', 'GET,HEAD,PUT,PATCH,POST,DELETE', 'authorization,content-type'],
    'browsers can reuse a preflight answer that still allows the app'
  );

  await admin.collection('_superusers').authWithPassword(adminEmail, password);
  await admin.collections.import(
    schema.filter(collection => !collectionNames.includes(collection.name)),
    false
  );
  await stop(server);
  for (const migration of [
    '1797400000_create_craft_collections.js',
    '1798800000_page_tag_rules.js',
  ])
    copyFileSync(path.join(root, 'pb_migrations', migration), path.join(migrationsDir, migration));
  server = await serve();

  const makeOwner = async username => {
    const email = `${username}@example.test`;
    const { id } = await admin.collection('users').create({
      username,
      email,
      password,
      passwordConfirm: password,
      verified: true,
    });
    const client = newClient();
    await client.collection('users').authWithPassword(email, password);
    return { id, client };
  };
  const createParent = ({ id, client }, name, fields = {}) =>
    client.collection(parentName).create({ user: id, name, restore_key: randomUUID(), ...fields });
  const createKit = ({ id, client }, title) =>
    client
      .collection('projects')
      .create({ user: id, title, status: 'stash', kit_category: 'full' });
  const createBook = ({ id, client }, title, totalPages) =>
    client.collection('coloring_books').create({
      user: id,
      title,
      status: 'in_stash',
      total_pages: totalPages,
    });
  const pagesOf = (client, book) =>
    client.collection('coloring_pages').getFullList({
      filter: client.filter('book = {:book}', { book }),
      sort: 'page_number',
    });
  const membersOf = (client, name, parent) =>
    client
      .collection(name)
      .getFullList({ filter: client.filter('parent = {:parent}', { parent }) });
  const owner = await makeOwner('collectionsowner');
  const other = await makeOwner('collectionsother');
  const unverified = await makeOwner('collectionsunverified');
  await admin.collection('users').update(unverified.id, { verified: false });

  await test('rules add existing and future matches independently and preserve manual edits', async () => {
    const account = await makeOwner('autorules');
    const { client, id: user } = account;
    const data = { user, name: 'Garden', color: '#14b8a6', slug: 'garden' };
    const kitTag = await client.collection('tags').create(data);
    const tag = await client.collection('coloring_tags').create(data);
    const kit = await createKit(account, 'Garden');
    const book = await createBook(account, 'Flowers', 3);
    const [first, second, third] = await pagesOf(client, book.id);
    await client.collection('coloring_book_tags').create({ book: book.id, tag: tag.id });
    const links = client.collection('coloring_page_tags');
    const link = await links.create({ page: first.id, tag: tag.id });
    await reject(
      other.client.collection('coloring_page_tags').create({ page: second.id, tag: tag.id }),
      400
    );
    await reject(createParent(other, 'Wrong owner', { auto_page_tag: tag.id }), 400);
    await client.collection('project_tags').create({ project: kit.id, tag: kitTag.id });
    const parent = await createParent(account, 'Garden', { auto_page_tag: tag.id });
    assert.deepEqual(
      await client.send('/api/og/collection-matches', {
        query: { parent: parent.id, project: kitTag.id, page: tag.id },
      }),
      { kits: 1, pages: 0 }
    );
    const pages = async () =>
      (await membersOf(client, pageJoin, parent.id)).map(row => row.page).sort();
    assert.deepEqual(await pages(), [first.id]);
    assert.equal((await membersOf(client, projectJoin, parent.id)).length, 0);
    await client.collection(parentName).update(parent.id, { auto_project_tag: kitTag.id });
    assert.equal((await membersOf(client, projectJoin, parent.id))[0].project, kit.id);
    const future = await createKit(account, 'Another');
    await client.collection('project_tags').create({ project: future.id, tag: kitTag.id });
    assert.equal((await membersOf(client, projectJoin, parent.id)).length, 2);
    const bulk = client =>
      client.send('/api/og/page-tags', {
        method: 'POST',
        body: { pages: [first.id, second.id], tags: [tag.id] },
      });
    await reject(bulk(other.client), 400);
    await bulk(client);
    await bulk(client);
    await links.delete(link.id);
    assert.deepEqual(await pages(), [first.id, second.id].sort());
    const removed = (await membersOf(client, pageJoin, parent.id)).find(
      row => row.page === second.id
    );
    await client.collection(pageJoin).delete(removed.id);
    await client.collection(parentName).update(parent.id, { name: 'Renamed' });
    assert.deepEqual(await pages(), [first.id]);
    await client.collection(parentName).update(parent.id, { auto_page_tag: '' });
    await links.create({ page: third.id, tag: tag.id });
    assert.deepEqual(await pages(), [first.id]);
    await reject(client.collection('tags').delete(kitTag.id), 400);
    for (const row of await client.collection('project_tags').getFullList())
      await client.collection('project_tags').delete(row.id);
    await client.collection('tags').delete(kitTag.id);
    assert.equal((await client.collection(parentName).getOne(parent.id)).auto_project_tag, '');
    assert.equal((await membersOf(client, projectJoin, parent.id)).length, 2);
  });

  await test('restoring rules preserves omissions and still adds future matches', async () => {
    const account = await makeOwner('restorerules');
    const { client, id: user } = account;
    const tag = await client
      .collection('coloring_tags')
      .create({ user, name: 'Spring', slug: 'spring', color: '#14b8a6' });
    const book = await createBook(account, 'Flowers', 3);
    const [first, second, third] = await pagesOf(client, book.id);
    const links = client.collection('coloring_page_tags');
    await links.create({ page: first.id, tag: tag.id });
    const parent = await client
      .collection(parentName)
      .create(
        { user, name: 'Spring', restore_key: randomUUID(), auto_page_tag: tag.id },
        { query: { archiveRestore: '1' } }
      );
    await client.send('/api/og/page-tags', {
      method: 'POST',
      body: { pages: [second.id], tags: [tag.id], archiveRestore: true },
    });
    await links.create({ page: third.id, tag: tag.id });
    assert.deepEqual(
      (await membersOf(client, pageJoin, parent.id)).map(row => row.page),
      [third.id]
    );
  });

  await test('finds each book once when only its pages have matching tags', async () => {
    const account = await makeOwner('pickerpages');
    const { client, id: user } = account;
    const tag = await client
      .collection('coloring_tags')
      .create({ user, name: 'Cozy', slug: 'cozy', color: '#14b8a6' });
    const book = await createBook(account, 'Woodland Walk', 8);
    const pages = await pagesOf(client, book.id);
    for (const page of [pages[2], pages[7]])
      await client.collection('coloring_page_tags').create({ page: page.id, tag: tag.id });
    await createBook(account, 'Ocean', 1);
    const result = await client.collection('coloring_books').getList(1, 30, {
      filter: collectionTitleFilter(client, 'book', 'coz'),
    });
    assert.deepEqual(
      result.items.map(item => item.id),
      [book.id]
    );
    assert.equal(result.totalItems, 1);
  });

  await test('finds tagged kits and books once alongside untagged title matches', async () => {
    const account = await makeOwner('pickertags');
    const { client, id: user } = account;
    for (const [table, relation, field, create] of [
      ['projects', 'project_tags', 'project', createKit],
      ['coloring_books', 'coloring_book_tags', 'book', createBook],
    ]) {
      const tags = await Promise.all(
        ['Winter', 'Winter break', 'Spring'].map(name =>
          client
            .collection(field === 'book' ? 'coloring_tags' : 'tags')
            .create({ user, name, color: '#14b8a6', slug: name.toLowerCase().replace(' ', '-') })
        )
      );
      const tagged = await create(account, 'Pines', 1);
      const titled = await create(account, 'Winter light', 1);
      await create(account, 'Clouds', 1);
      for (const tag of tags)
        await client.collection(relation).create({ [field]: tagged.id, tag: tag.id });
      const filter =
        client.filter('user = {:user}', { user }) +
        ' && ' +
        collectionTitleFilter(client, field, 'wint');
      const result = await client.collection(table).getList(1, 30, { filter, sort: 'title' });
      assert.deepEqual(
        result.items.map(item => item.id),
        [tagged.id, titled.id]
      );
      assert.equal(result.totalItems, 2);
    }
  });

  await test('validates paired civil days and preserves the restore identity', async () => {
    const ownerParents = owner.client.collection(parentName);
    const undated = await createParent(owner, '  Test dates  ');
    assert.equal(undated.name, 'Test dates');
    assert.equal(undated.start_day, '');
    assert.equal(undated.end_day, '');
    const leap = await createParent(owner, 'Test dates', {
      start_day: '2028-02-29',
      end_day: '2028-02-29',
    });
    assert.equal(leap.start_day, '2028-02-29');
    assert.equal(leap.end_day, '2028-02-29');
    for (const fields of [
      { name: '   ' },
      { name: '𐐀'.repeat(41) },
      { description: 'x'.repeat(2001) },
      { start_day: '2028-02-29' },
      { end_day: '2028-03-01' },
      { start_day: '2027-02-29', end_day: '2027-03-01' },
      { start_day: '2028-04-31', end_day: '2028-05-01' },
      { start_day: '2028-2-01', end_day: '2028-02-09' },
      { start_day: '2028-03-01', end_day: '2028-02-29' },
      { restore_key: '10000000-1000-1000-8000-100000000000' },
      { restore_key: leap.restore_key },
    ]) {
      await reject(createParent(owner, 'Invalid metadata', fields), 400);
    }
    await reject(createParent(owner, 'Excess body', { extra: 'x'.repeat(32 * 1024) }), 413);
    await reject(ownerParents.update(leap.id, { start_day: '' }), 400);
    await reject(ownerParents.update(leap.id, { user: other.id }), 400);
    await reject(ownerParents.update(leap.id, { restore_key: randomUUID() }), 400);
    const cleared = await ownerParents.update(leap.id, { start_day: '', end_day: '' });
    assert.equal(cleared.start_day, '');
    assert.equal(cleared.end_day, '');
    assert.equal(cleared.restore_key, leap.restore_key);
    assert.equal(
      (await createParent(other, 'Same restore key', { restore_key: leap.restore_key })).user,
      other.id
    );
  });

  await test('keeps both membership endpoints private and enforces unique pairs', async () => {
    const parent = await createParent(owner, 'Permissions');
    const otherParent = await createParent(other, 'Permissions');
    const kit = await createKit(owner, 'Owned kit');
    const otherKit = await createKit(other, 'Foreign kit');
    const book = await createBook(owner, 'Owned book', 1);
    const otherBook = await createBook(other, 'Foreign book', 1);
    const [page] = await pagesOf(owner.client, book.id);
    const [otherPage] = await pagesOf(other.client, otherBook.id);
    const ownerParents = owner.client.collection(parentName);
    await reject(createParent(owner, 'Forged owner', { user: other.id }), 400);
    await reject(createParent(unverified, 'Unverified owner'), 400);
    await reject(other.client.collection(parentName).getOne(parent.id), 404);
    await reject(other.client.collection(parentName).delete(parent.id), 404);

    for (const [name, field, target, foreignTarget] of [
      [projectJoin, 'project', kit.id, otherKit.id],
      [pageJoin, 'page', page.id, otherPage.id],
    ]) {
      const ownerJoins = owner.client.collection(name);
      const otherJoins = other.client.collection(name);
      const join = await ownerJoins.create({ parent: parent.id, [field]: target });
      await reject(ownerJoins.create({ parent: parent.id, [field]: target }), 400);
      await reject(ownerJoins.create({ parent: otherParent.id, [field]: target }), 400);
      await reject(ownerJoins.create({ parent: parent.id, [field]: foreignTarget }), 400);
      await reject(ownerJoins.update(join.id, { parent: otherParent.id }), 403);
      assert.deepEqual(await membersOf(other.client, name, parent.id), []);
      await reject(otherJoins.getOne(join.id), 404);
      await reject(otherJoins.delete(join.id), 404);

      // Privileged fixture simulates a stale foreign target to independently verify join read rules.
      const stale = await admin
        .collection(name)
        .create({ parent: parent.id, [field]: foreignTarget });
      assert.deepEqual(
        (await membersOf(owner.client, name, parent.id)).map(item => item.id),
        [join.id]
      );
      await reject(ownerJoins.delete(stale.id), 404);
      await admin.collection(name).delete(stale.id);
    }
    assert.equal((await ownerParents.getOne(parent.id)).id, parent.id);
  });

  await test('shelf paging returns exact totals with a bounded owner-only cover set', async () => {
    const stuffed = await createParent(owner, 'shelf % first');
    const empty = await createParent(owner, 'Shelf % second');
    await createParent(owner, 'Shelf wildcard control');
    await createParent(other, 'Shelf % private');
    const kits = await Promise.all(
      Array.from({ length: 5 }, (_, index) => createKit(owner, `Shelf kit ${index}`))
    );
    const book = await createBook(owner, 'Shelf book', 5);
    const pages = await pagesOf(owner.client, book.id);
    for (const [name, field, records] of [
      [projectJoin, 'project', kits],
      [pageJoin, 'page', pages],
    ]) {
      for (const record of records) {
        await owner.client.collection(name).create({ parent: stuffed.id, [field]: record.id });
      }
    }
    const foreignKit = await createKit(other, 'Private cover');
    const foreignBook = await createBook(other, 'Private cover book', 1);
    const [foreignPage] = await pagesOf(other.client, foreignBook.id);
    await admin.collection(projectJoin).create({ parent: stuffed.id, project: foreignKit.id });
    await admin.collection(pageJoin).create({ parent: stuffed.id, page: foreignPage.id });

    await reject(summary(newClient()), 401);
    await reject(summary(unverified.client), 403);
    const first = await summary(owner.client, { q: 'SHELF %', perPage: 1 });
    const expectedIds = records =>
      records
        .map(record => record.id)
        .sort()
        .slice(0, 4);
    assert.deepEqual(first, {
      page: 1,
      perPage: 1,
      totalItems: 2,
      totalPages: 2,
      items: [
        {
          id: stuffed.id,
          user: owner.id,
          name: stuffed.name,
          description: '',
          start_day: '',
          end_day: '',
          restore_key: stuffed.restore_key,
          created: stuffed.created,
          updated: stuffed.updated,
          projectCount: 5,
          pageCount: 5,
          projectIds: expectedIds(kits),
          pageIds: expectedIds(pages),
        },
      ],
    });
    const second = await summary(owner.client, { q: 'shelf %', perPage: 1, page: 2 });
    assert.deepEqual(
      second.items.map(({ id, projectCount, pageCount, projectIds, pageIds }) => ({
        id,
        projectCount,
        pageCount,
        projectIds,
        pageIds,
      })),
      [{ id: empty.id, projectCount: 0, pageCount: 0, projectIds: [], pageIds: [] }]
    );
    assert.deepEqual(await summary(owner.client, { q: 'shelf %', perPage: 1, page: 3 }), {
      page: 3,
      perPage: 1,
      totalItems: 2,
      totalPages: 2,
      items: [],
    });
    const accented = await createParent(owner, 'Noël à Paris');
    const accentedMatch = await summary(owner.client, { q: 'NOËL À' });
    assert.equal(accentedMatch.totalItems, 1);
    assert.deepEqual(
      accentedMatch.items.map(item => item.id),
      [accented.id]
    );
    for (const query of [{ page: 0 }, { perPage: 31 }, { q: 'x'.repeat(121) }]) {
      await reject(summary(owner.client, query), 400);
    }
  });

  await test('reverse relations scope Notes to exact members and de-duplicate overlaps', async () => {
    const parent = await createParent(owner, 'Notes scope');
    const overlap = await createParent(owner, 'Notes overlap');
    const kit = await createKit(owner, 'Notes scope kit');
    const excludedKit = await createKit(owner, 'Outside notes scope');
    const book = await createBook(owner, 'Notes scope book', 2);
    const [page, excludedPage] = await pagesOf(owner.client, book.id);
    for (const [join, target, member, excluded, notes, userField] of [
      [projectJoin, 'project', kit, excludedKit, 'progress_notes', {}],
      [pageJoin, 'page', page, excludedPage, 'coloring_page_progress_notes', { user: owner.id }],
    ]) {
      for (const collection of [parent, overlap]) {
        await owner.client.collection(join).create({ parent: collection.id, [target]: member.id });
      }
      const ownerNotes = owner.client.collection(notes);
      const note = ({ id }, date) => ({
        [target]: id,
        ...userField,
        content: 'Scope fixture',
        date,
      });
      const included = await ownerNotes.create(note(member, '2028-02-01T12:00:00Z'));
      for (let index = 0; index < 31; index++) {
        await ownerNotes.create(note(excluded, '2028-03-01T12:00:00Z'));
      }
      const reverse = `${target}.${join}_via_${target}.parent`;
      const filter = owner.client.filter(`(${reverse} ?= {:first} || ${reverse} ?= {:second})`, {
        first: parent.id,
        second: overlap.id,
      });
      const result = await ownerNotes.getList(1, 30, { filter, sort: '-date,-id' });
      assert.equal(result.totalItems, 1);
      assert.deepEqual(
        result.items.map(item => item.id),
        [included.id]
      );
      assert.deepEqual(await ownerNotes.getFullList({ filter }), result.items);
      assert.deepEqual(await other.client.collection(notes).getFullList({ filter }), []);
    }
  });

  await test('deletion cascades remove only the intended memberships or owning account', async () => {
    const target = await makeOwner('collectionscascade');
    const shelf = await createParent(target, 'Keep during item deletions');
    const removedShelf = await createParent(target, 'Remove first');
    const ownedKits = target.client.collection('projects');
    const ownedBooks = target.client.collection('coloring_books');
    const ownedPages = target.client.collection('coloring_pages');
    const keptKit = await createKit(target, 'Keep this kit');
    const removedKit = await createKit(target, 'Remove this kit');
    const projectNote = await target.client.collection('progress_notes').create({
      project: keptKit.id,
      content: 'Keep this note',
      date: '2028-02-01T12:00:00Z',
    });
    const book = await createBook(target, 'Reduce first, then remove', 2);
    const [keptPage, removedPage] = await pagesOf(target.client, book.id);
    const pageNote = await target.client.collection('coloring_page_progress_notes').create({
      user: target.id,
      page: keptPage.id,
      content: 'Keep this page note',
      date: '2028-02-01T12:00:00Z',
    });
    for (const [name, field, kept, removed] of [
      [projectJoin, 'project', keptKit.id, removedKit.id],
      [pageJoin, 'page', keptPage.id, removedPage.id],
    ]) {
      const joins = target.client.collection(name);
      await joins.create({ parent: shelf.id, [field]: kept });
      await joins.create({ parent: shelf.id, [field]: removed });
      await joins.create({ parent: removedShelf.id, [field]: kept });
    }

    await target.client.collection(parentName).delete(removedShelf.id);
    for (const name of [projectJoin, pageJoin]) {
      assert.deepEqual(await membersOf(admin, name, removedShelf.id), []);
    }
    assert.equal((await ownedKits.getOne(keptKit.id)).id, keptKit.id);
    assert.equal((await ownedPages.getOne(keptPage.id)).id, keptPage.id);
    for (const [name, note] of [
      ['progress_notes', projectNote],
      ['coloring_page_progress_notes', pageNote],
    ]) {
      assert.equal((await target.client.collection(name).getOne(note.id)).id, note.id);
    }

    await ownedKits.delete(removedKit.id);
    assert.deepEqual(
      (await membersOf(admin, projectJoin, shelf.id)).map(item => item.project),
      [keptKit.id]
    );
    await target.client.send(`/api/coloring/books/${book.id}/reduce-pages`, {
      method: 'POST',
      body: { targetTotalPages: 1 },
    });
    assert.deepEqual(
      (await membersOf(admin, pageJoin, shelf.id)).map(item => item.page),
      [keptPage.id]
    );
    await ownedBooks.delete(book.id);
    assert.deepEqual(await membersOf(admin, pageJoin, shelf.id), []);
    assert.equal((await target.client.collection(parentName).getOne(shelf.id)).id, shelf.id);

    const lastBook = await createBook(target, 'Delete with account', 1);
    const [lastPage] = await pagesOf(target.client, lastBook.id);
    await target.client.collection(pageJoin).create({ parent: shelf.id, page: lastPage.id });
    await admin.collection('users').delete(target.id);
    await reject(admin.collection(parentName).getOne(shelf.id), 404);
    for (const name of [projectJoin, pageJoin]) {
      assert.deepEqual(await membersOf(admin, name, shelf.id), []);
    }
  });
} finally {
  await stop(server);
}
