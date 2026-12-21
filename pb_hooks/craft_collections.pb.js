/// <reference path="../pb_data/types.d.ts" />

onRecordValidate(e => {
  const record = e.record;
  const original = record.original();
  if (!record.isNew() && record.getString('user') !== original.getString('user')) {
    throw new BadRequestError('Invalid owner.', {
      user: new ValidationError('validation_immutable', 'Record ownership cannot be changed.'),
    });
  }
  if (!record.isNew() && record.getString('restore_key') !== original.getString('restore_key')) {
    throw new BadRequestError('Invalid restore key.', {
      restore_key: new ValidationError('validation_immutable', 'Restore keys cannot be changed.'),
    });
  }

  const name = record.getString('name').trim();
  if (!name || name.length > 80) {
    throw new BadRequestError('Invalid collection name.', {
      name: new ValidationError('validation_name_length', 'Enter a name of 1 to 80 characters.'),
    });
  }
  if (record.getString('description').length > 2000) {
    throw new BadRequestError('Invalid collection description.', {
      description: new ValidationError(
        'validation_description_length',
        'Enter a description of up to 2,000 characters.'
      ),
    });
  }
  record.set('name', name);

  const isCivilDay = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  const start = record.getString('start_day');
  const end = record.getString('end_day');
  if ((start || end) && (!isCivilDay(start) || !isCivilDay(end) || start > end)) {
    throw new BadRequestError('Invalid collection dates.', {
      start_day: new ValidationError(
        'validation_day_range',
        'Provide two valid calendar dates with the start on or before the end.'
      ),
    });
  }

  e.next();
}, 'craft_collections');

routerUse(e => {
  const path = e.request.url.path;
  const method = e.request.method;
  const collection =
    /^(?:\/api\/collections\/)(craft_collections|craft_collection_projects|craft_collection_pages|pbc_179740000[012])\/records(?:\/[^/]+)?\/?$/.test(
      path
    );
  if (collection && (method === 'POST' || method === 'PATCH')) {
    return $apis.bodyLimit(32 * 1024).func(e);
  }
  return e.next();
});

routerAdd(
  'GET',
  '/api/og/collections',
  e => {
    if (!e.auth.getBool('verified')) {
      throw new ForbiddenError('Email verification is required.');
    }

    const query = e.requestInfo().query;
    const page = Number(query.page ?? '1');
    const perPage = Number(query.perPage ?? '30');
    const search = (query.q ?? '').trim();
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1_000_000 ||
      !Number.isInteger(perPage) ||
      perPage < 1 ||
      perPage > 30 ||
      search.length > 120
    ) {
      throw new BadRequestError('Invalid collection shelf query.');
    }

    const params = {
      user: e.auth.id,
      limit: perPage,
      offset: (page - 1) * perPage,
    };
    const model = new DynamicModel({
      id: '',
      user: '',
      name: '',
      description: '',
      start_day: '',
      end_day: '',
      restore_key: '',
      created: '',
      updated: '',
      totalItems: 0,
      projectCount: 0,
      pageCount: 0,
      projectIds: '',
      pageIds: '',
    });
    const rows = arrayOf(model);
    if (search) {
      // SQLite only folds ASCII case, so match names here to cover accented letters.
      const named = arrayOf(new DynamicModel({ id: '', name: '' }));
      e.app
        .db()
        .newQuery('SELECT id, name FROM craft_collections WHERE user = {:user}')
        .bind({ user: e.auth.id })
        .all(named);
      const wanted = search.toLowerCase();
      params.matches = JSON.stringify(
        named.filter(row => row.name.toLowerCase().includes(wanted)).map(row => row.id)
      );
    }
    const searchFilter = search ? 'AND id IN (SELECT value FROM json_each({:matches}))' : '';
    e.app
      .db()
      .newQuery(
        `
        WITH shelf AS (
          SELECT id, user, name, description, start_day, end_day, restore_key, created, updated
          FROM craft_collections
          WHERE user = {:user} ${searchFilter}
          ORDER BY name COLLATE NOCASE, id
          LIMIT {:limit} OFFSET {:offset}
        ),
        totals AS (
          SELECT COUNT(*) AS totalItems
          FROM craft_collections
          WHERE user = {:user} ${searchFilter}
        )
        SELECT
          COALESCE(shelf.id, '') AS id, COALESCE(shelf.user, '') AS user,
          COALESCE(shelf.name, '') AS name, COALESCE(shelf.description, '') AS description,
          COALESCE(shelf.start_day, '') AS start_day, COALESCE(shelf.end_day, '') AS end_day,
          COALESCE(shelf.restore_key, '') AS restore_key,
          COALESCE(shelf.created, '') AS created, COALESCE(shelf.updated, '') AS updated,
          totals.totalItems,
          (SELECT COUNT(*)
           FROM craft_collection_projects m
           JOIN projects p ON p.id = m.project AND p.user = {:user}
           WHERE m.parent = shelf.id) AS projectCount,
          (SELECT COUNT(*)
           FROM craft_collection_pages m
           JOIN coloring_pages p ON p.id = m.page
           JOIN coloring_books b ON b.id = p.book AND b.user = {:user}
           WHERE m.parent = shelf.id) AS pageCount,
          (SELECT json_group_array(id) FROM (
             SELECT m.project AS id FROM craft_collection_projects m
             JOIN projects p ON p.id = m.project AND p.user = {:user}
             WHERE m.parent = shelf.id ORDER BY m.project LIMIT 4
          )) AS projectIds,
          (SELECT json_group_array(id) FROM (
             SELECT m.page AS id FROM craft_collection_pages m
             JOIN coloring_pages p ON p.id = m.page
             JOIN coloring_books b ON b.id = p.book AND b.user = {:user}
             WHERE m.parent = shelf.id ORDER BY m.page LIMIT 4
          )) AS pageIds
        FROM totals LEFT JOIN shelf ON true
        ORDER BY shelf.name COLLATE NOCASE, shelf.id
      `
      )
      .bind(params)
      .all(rows);

    const totalItems = rows[0].totalItems;
    const items = [];
    for (const row of rows) {
      if (!row.id) continue;
      items.push({
        id: row.id,
        user: row.user,
        name: row.name,
        description: row.description,
        start_day: row.start_day,
        end_day: row.end_day,
        restore_key: row.restore_key,
        created: row.created,
        updated: row.updated,
        projectCount: row.projectCount,
        pageCount: row.pageCount,
        projectIds: JSON.parse(row.projectIds),
        pageIds: JSON.parse(row.pageIds),
      });
    }
    return e.json(200, {
      page,
      perPage,
      totalItems,
      totalPages: Math.ceil(totalItems / perPage),
      items,
    });
  },
  $apis.requireAuth('users')
);
