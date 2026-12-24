const history = 'gemsflow_import_items';
const children = ['project_tags', 'progress_notes', 'time_entries', 'kit_colors'];
const hasRows = (app, name, project) =>
  app.findRecordsByFilter(name, 'project = {:project}', '', 1, 0, { project }).length > 0;
// SQLite builds the lists, so a long history stays quick. Saved receipts depend on this exact text.
function fingerprint(app, id) {
  const kit = app.findRecordById('projects', id);
  const related = children.concat(['randomizer_spins']).map(name => {
    const row = new DynamicModel({ list: '' });
    app
      .db()
      .newQuery(
        `SELECT json_group_array(json_array(id, updated)) AS list
        FROM (SELECT id, updated FROM ${name} WHERE project = {:id} ORDER BY id)`
      )
      .bind({ id })
      .one(row);
    return row.list;
  });
  return $security.sha256(
    `[${kit.getInt('revision')},${JSON.stringify(kit.getString('updated'))},[${related.join()}]]`
  );
}
function names(app, user, collection) {
  const known = new Map();
  const rows = arrayOf(new DynamicModel({ id: '', name: '' }));
  app
    .db()
    .newQuery(`SELECT id, name FROM ${collection} WHERE user = {:user} ORDER BY id`)
    .bind({ user })
    .all(rows);
  for (const row of rows) {
    const key = row.name.normalize('NFC').trim().toLowerCase();
    if (!known.has(key)) known.set(key, row.id);
  }
  return known;
}
function named(app, user, collection, value, known = names(app, user, collection)) {
  const name = value.trim();
  const key = name.normalize('NFC').toLowerCase();
  if (known.has(key)) return known.get(key);
  const record = new Record(app.findCollectionByNameOrId(collection));
  record.set('user', user);
  record.set('name', name);
  if (collection === 'tags') {
    record.set('slug', key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tag');
    record.set('color', '#8b5cf6');
  }
  app.save(record);
  return record.id;
}
function applyFields(app, user, kit, values, create, previous) {
  function assign(key, value) {
    if (!create) previous[key] = kit.getString(key);
    kit.set(key, value);
  }
  if (create) {
    kit.set('user', user);
    kit.set('title', values.title);
    kit.set('status', values.status);
    kit.set('kit_category', 'full');
  }
  const textFields = {
    company: 'company',
    artist: 'artist',
    notes: 'general_notes',
    drillShape: 'drill_shape',
    drillCoverage: 'drill_coverage',
    sourceUrl: 'source_url',
    outcome: 'outcome',
    datePurchased: 'date_purchased',
    dateReceived: 'date_received',
    dateStarted: 'date_started',
    dateCompleted: 'date_completed',
  };
  for (const key of Object.keys(textFields)) {
    const field = textFields[key];
    const value = values[key];
    if (typeof value !== 'string' || !value.trim() || kit.getString(field).trim()) continue;
    if (key === 'sourceUrl' && !/^https?:\/\//i.test(value))
      throw new BadRequestError('Invalid kit link.');
    assign(
      field,
      key === 'company' || key === 'artist'
        ? named(app, user, key === 'company' ? 'companies' : 'artists', value)
        : value
    );
  }
  const numbers = {
    rating: 'rating',
    width: 'width',
    height: 'height',
    totalDiamonds: 'total_diamonds',
    colorCount: 'color_count',
  };
  for (const key of Object.keys(numbers)) {
    const field = numbers[key];
    if (typeof values[key] === 'number' && values[key] > 0 && !kit.getFloat(field))
      assign(field, values[key]);
  }
  const money = {
    price: 'price',
    shippingCost: 'shipping_cost',
    tax: 'tax',
    totalCost: 'total_paid',
  };
  const currency = kit.getString('currency');
  if (currency && values.currency && values.currency !== currency) return;
  if (
    !currency &&
    values.currency &&
    !Object.values(money).some(field => kit.getBool(field + '_has_value'))
  )
    assign('currency', values.currency);
  for (const key of Object.keys(money)) {
    const field = money[key];
    if (typeof values[key] === 'number' && !kit.getBool(field + '_has_value')) {
      assign(field, values[key]);
      assign(field + '_has_value', true);
    }
  }
}

function addChildren(app, user, id, data, state) {
  function add(name, values) {
    const record = new Record(app.findCollectionByNameOrId(name));
    record.set('project', id);
    if (name !== 'project_tags') record.set('user', user);
    for (const key of Object.keys(values)) if (values[key] != null) record.set(key, values[key]);
    app.save(record);
    state.added[name].push(record.id);
  }
  const tags = data.fields.tags || [];
  if (!Array.isArray(tags)) throw new BadRequestError('Invalid tag list.');
  if (tags.length && !hasRows(app, 'project_tags', id)) {
    const seen = new Set();
    const known = names(app, user, 'tags');
    for (const name of tags) {
      if (typeof name !== 'string' || !name.trim()) continue;
      const key = name.normalize('NFC').trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      add('project_tags', { tag: named(app, user, 'tags', name, known) });
    }
  }
  if (!hasRows(app, 'time_entries', id)) {
    for (const entry of data.timeEntries || []) {
      if (!Number.isSafeInteger(entry.minutes) || entry.minutes <= 0)
        throw new BadRequestError('Invalid session.');
      add('time_entries', {
        minutes: entry.minutes,
        started_at: entry.startedAt,
        ended_at: entry.endedAt,
      });
    }
  }
  if (!hasRows(app, 'kit_colors', id)) {
    for (const c of data.kitColors || [])
      add('kit_colors', {
        code: c.code,
        catalog: c.catalog || 'DMC',
        name: c.name,
        drill_type: c.drillType,
        color_problem: c.problem,
        bags_required: c.bagsRequired,
        bags_short: c.bagsShort,
        added_to_spares: c.addedToSpares,
      });
  }
}
function undo(app, kit, receipt, state) {
  if (state.create) {
    app.delete(kit);
    return { outcome: 'removed' };
  }
  for (const name of children)
    for (const id of state.added[name]) {
      const child = app.findRecordById(name, id);
      if (child.getString('project') !== kit.id) throw new BadRequestError('Kit changed.');
      app.delete(child);
    }
  const current = app.findRecordById('projects', kit.id);
  for (const key of Object.keys(state.previous)) current.set(key, state.previous[key]);
  app.save(current);
  app.delete(receipt);
  return { outcome: 'restored' };
}

function importListItem(app, user, action, data, existing) {
  const { batch, source, digest, fields } = data;
  const stock = source.startsWith('stock-');
  const name = stock ? 'spare_drills' : 'custom_colors';
  const relation = stock ? 'stock' : 'color';
  if (action === 'undo') {
    const row = app.findRecordById(name, existing.getString(relation));
    if (row.getString('user') !== user) throw new ForbiddenError();
    if (row.getString('updated') !== JSON.parse(existing.getString('state')).updated)
      return { outcome: 'kept' };
    app.delete(row);
    return { outcome: 'removed' };
  }
  if (
    typeof digest !== 'string' ||
    !/^[a-f0-9]{64}$/.test(digest) ||
    !fields ||
    typeof fields.code !== 'string' ||
    !fields.code.trim()
  )
    throw new BadRequestError('Invalid color.');
  const code = fields.code.trim();
  const catalog = stock && typeof fields.catalog === 'string' ? fields.catalog.trim() : '';
  if (stock && !catalog) throw new BadRequestError('Missing catalog.');
  const duplicate = app.findRecordsByFilter(
    name,
    'user = {:user} && code:lower = {:code}' + (stock ? ' && catalog:lower = {:catalog}' : ''),
    '',
    1,
    0,
    { user, code: code.toLowerCase(), catalog: catalog.toLowerCase() }
  );
  if (duplicate.length) return { outcome: 'already_imported' };
  const row = new Record(app.findCollectionByNameOrId(name));
  row.set('user', user);
  row.set('code', code);
  row.set('name', fields.name ?? '');
  if (stock) {
    row.set('catalog', catalog);
    for (const key of [
      'round',
      'square',
      'special',
      'crystalRound',
      'crystalSquare',
      'crystalSpecial',
    ]) {
      const amount = fields[key] ?? 0;
      if (!Number.isFinite(amount) || amount < 0) throw new BadRequestError('Invalid bag count.');
      row.set(
        key.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase()),
        amount
      );
    }
  } else row.set('hex', fields.hex ?? '');
  app.save(row);
  const receipt = new Record(app.findCollectionByNameOrId(history));
  receipt.set('user', user);
  receipt.set(relation, row.id);
  receipt.set('source', source);
  receipt.set('batch', batch);
  receipt.set('digest', digest);
  receipt.set('pending', '[]');
  receipt.set('state', JSON.stringify({ updated: row.getString('updated') }));
  app.save(receipt);
  return { outcome: 'created' };
}

function run(app, user, action, data, files) {
  const { batch, source, digest } = data;
  const existing = app.findRecordsByFilter(
    history,
    'user = {:user} && source = {:source}',
    '',
    1,
    0,
    { user, source }
  )[0];
  if (action === 'apply' && existing)
    return { outcome: 'already_imported', project: existing.getString('project') };
  if (action !== 'apply' && (!existing || existing.getString('batch') !== batch))
    return { outcome: 'absent' };
  if (!source.startsWith('kit-')) return importListItem(app, user, action, data, existing);
  const create = !existing && !data.project;
  const kit = create
    ? new Record(app.findCollectionByNameOrId('projects'))
    : app.findRecordById('projects', existing ? existing.getString('project') : data.project);
  if (!create && kit.getString('user') !== user) throw new ForbiddenError();
  const receipt = existing || new Record(app.findCollectionByNameOrId(history));
  const state = existing
    ? JSON.parse(existing.getString('state'))
    : {
        create,
        previous: {},
        added: { project_tags: [], progress_notes: [], kit_colors: [], time_entries: [] },
        photos: [],
      };
  if (existing && state.fingerprint !== fingerprint(app, kit.id)) return { outcome: 'kept' };
  if (action === 'undo') {
    // For the pause in gemsflow.pb.js: an Undo request doesn't list the rows it removes.
    data.removed = children.flatMap(name => state.added[name]);
    return undo(app, kit, receipt, state);
  }
  if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest))
    throw new BadRequestError('Invalid ZIP identity.');
  if (action === 'apply') {
    const pending = data.pending ?? [];
    if (
      !Array.isArray(pending) ||
      new Set(pending).size !== pending.length ||
      pending.some(id => typeof id !== 'string' || !/^(cover|note)-[a-f0-9]{64}$/.test(id))
    )
      throw new BadRequestError('Invalid photo list.');
    receipt.set('pending', JSON.stringify(pending));
    if (
      !Array.isArray(data.timeEntries ?? []) ||
      !Array.isArray(data.kitColors ?? []) ||
      !data.fields ||
      typeof data.fields !== 'object'
    )
      throw new BadRequestError('Invalid kit.');
    // Keep in sync with KIT_LIMITS in src/features/import-export/gemsflow/match.ts.
    if (
      (data.kitColors ?? []).length > 1000 ||
      (data.timeEntries ?? []).length > 1000 ||
      pending.length > 100 ||
      (data.fields.tags ?? []).length > 100
    )
      throw new BadRequestError('This kit is too large to import.');
    if (create)
      kit.set(
        'id',
        $security
          .sha256(user + '\0' + '6045938d-d146-43d8-a60d-d1b9541bbcbe' + '\0' + source)
          .slice(0, 15)
      );
    applyFields(app, user, kit, data.fields, create, state.previous);
    if (create || Object.keys(state.previous).length) app.save(kit);
    addChildren(app, user, kit.id, data, state);
    receipt.set('user', user);
    receipt.set('project', kit.id);
    receipt.set('batch', batch);
    receipt.set('source', source);
    receipt.set('digest', digest);
  } else {
    const photo = data.photo;
    if (
      receipt.getString('digest') !== digest ||
      !photo ||
      !files ||
      files.length !== 1 ||
      !/^(cover|note)-[a-f0-9]{64}$/.test(photo.itemId)
    )
      throw new BadRequestError('Invalid photo.');
    if (state.photos.includes(photo.itemId)) return { outcome: 'already_uploaded' };
    const pending = JSON.parse(receipt.getString('pending'));
    if (
      !pending.includes(photo.itemId) ||
      !photo.itemId.startsWith(photo.kind === 'cover' ? 'cover-' : 'note-')
    )
      throw new BadRequestError('Unexpected photo.');
    receipt.set('pending', JSON.stringify(pending.filter(id => id !== photo.itemId)));
    if (photo.kind === 'cover') {
      if (kit.getString('image')) return { outcome: 'kept' };
      state.previous.image = '';
      kit.set('image', files[0]);
      app.save(kit);
    } else if (photo.kind === 'progress') {
      const note = new Record(app.findCollectionByNameOrId('progress_notes'));
      note.set('project', kit.id);
      note.set('image', files[0]);
      note.set('content', photo.title || '');
      note.set('date', photo.date || new Date().toISOString());
      app.save(note);
      state.added.progress_notes.push(note.id);
    } else throw new BadRequestError('Invalid photo kind.');
    state.photos.push(photo.itemId);
  }
  state.fingerprint = fingerprint(app, kit.id);
  receipt.set('state', JSON.stringify(state));
  app.save(receipt);
  return {
    outcome: action === 'photo' ? 'uploaded' : create ? 'created' : 'filled',
    project: kit.id,
  };
}
module.exports = { run };
