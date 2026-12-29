/// <reference path="../pb_data/types.d.ts" />

require(`${__hooks}/record_request_observer.js`);

const CRAFTING_TRACKED_COLLECTIONS = require(`${__hooks}/crafting_activity.js`).TRACKED_COLLECTIONS;

onRecordCreateRequest(
  e => {
    require(`${__hooks}/crafting_activity.js`).afterRequest(e);
  },
  ...CRAFTING_TRACKED_COLLECTIONS
);

onRecordUpdateRequest(
  e => {
    require(`${__hooks}/crafting_activity.js`).afterRequest(e);
  },
  ...CRAFTING_TRACKED_COLLECTIONS
);

onRecordDeleteRequest(
  e => {
    require(`${__hooks}/crafting_activity.js`).afterRequest(e);
  },
  ...CRAFTING_TRACKED_COLLECTIONS
);

onRecordCreateRequest(e => {
  require(`${__hooks}/crafting_activity.js`).validateMarkDay(e.record.getString('day'), Date.now());
  e.next();
}, 'crafting_day_marks');

onRecordUpdateRequest(e => {
  const original = e.record.original();
  for (const field of ['user', 'day', 'craft']) {
    if (e.record.getString(field) !== original.getString(field)) {
      throw new ForbiddenError('Only the selected projects can change.');
    }
  }
  e.next();
}, 'crafting_day_marks');

onRecordValidate(e => {
  const mark = e.record;
  const craft = mark.getString('craft');
  const projects = mark.getStringSlice('projects');
  const pages = mark.getStringSlice('pages');
  const owner = mark.getString('user');
  const invalid = () => new BadRequestError('Choose your own projects for this craft.');
  if ((projects.length && craft !== 'diamond') || (pages.length && craft !== 'coloring'))
    throw invalid();
  const ids = projects.length ? projects : pages;
  if (ids.length) {
    const query = projects.length
      ? 'SELECT COUNT(*) AS count FROM projects WHERE user = {:owner} AND id IN (SELECT value FROM json_each({:ids}))'
      : `SELECT COUNT(*) AS count FROM coloring_pages p
         JOIN coloring_books b ON b.id = p.book
         WHERE b.user = {:owner} AND p.id IN (SELECT value FROM json_each({:ids}))`;
    const owned = new DynamicModel({ count: 0 });
    e.app
      .db()
      .newQuery(query)
      .bind({ owner, ids: JSON.stringify(ids) })
      .one(owned);
    if (owned.count !== ids.length) throw invalid();
  }
  e.next();
}, 'crafting_day_marks');

routerAdd(
  'POST',
  '/api/og/crafting-days/restore',
  e => {
    const data = e.requestInfo().body;
    const user = e.auth.id;
    if (!e.auth.getBool('verified') || data.user !== user) throw new ForbiddenError();
    const { day, craft } = data;
    if (typeof day !== 'string' || !['', 'diamond', 'coloring'].includes(craft))
      throw new BadRequestError('Invalid crafting day.');
    require(`${__hooks}/crafting_activity.js`).validateMarkDay(day, Date.now(), true);
    e.app.runInTransaction(app => {
      const collection = app.findCollectionByNameOrId('crafting_day_marks');
      const [existing] = app.findRecordsByFilter(
        collection,
        'user = {:user} && day = {:day} && craft = {:craft}',
        '',
        1,
        0,
        { user, day, craft }
      );
      const mark = existing || new Record(collection);
      mark.set('user', user);
      mark.set('day', day);
      mark.set('craft', craft);
      for (const field of ['projects', 'pages']) {
        const ids = data[field];
        if (
          !Array.isArray(ids) ||
          ids.some(id => typeof id !== 'string' || !/^[a-z0-9]{15}$/.test(id))
        ) {
          throw new BadRequestError('Invalid crafting day projects.');
        }
        mark.set(field, Array.from(new Set([...mark.getStringSlice(field), ...ids])));
      }
      app.save(mark);
    });
    return e.noContent(204);
  },
  $apis.requireAuth('users')
);
