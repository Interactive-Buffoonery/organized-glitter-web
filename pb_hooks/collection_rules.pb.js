/// <reference path="../pb_data/types.d.ts" />

require(`${__hooks}/record_request_observer.js`);

// Restore membership from the saved list, including any manual exclusions.
onRecordCreateRequest(
  e => {
    if (e.requestInfo().query.archiveRestore === '1') e.record.set('og_archive_restore', true);
    e.next();
  },
  'craft_collections',
  'project_tags'
);

onRecordCreateExecute(
  e => require(`${__hooks}/collection_rules.js`).apply(e, true),
  'craft_collections',
  'project_tags',
  'coloring_page_tags'
);
onRecordUpdateExecute(
  e => require(`${__hooks}/collection_rules.js`).apply(e, false),
  'craft_collections',
  'project_tags'
);

routerAdd(
  'GET',
  '/api/og/collection-matches',
  e => {
    if (!e.auth.getBool('verified')) throw new ForbiddenError();
    const { project, page, parent } = e.requestInfo().query;
    const { preview } = require(`${__hooks}/collection_rules.js`);
    const count = (kind, tag) =>
      tag ? preview(e.app, kind, { user: e.auth.id, parent: parent || '', tag }) : 0;
    return e.json(200, { kits: count('project', project), pages: count('page', page) });
  },
  $apis.requireAuth('users')
);

routerAdd(
  'POST',
  '/api/og/page-tags',
  e => {
    if (!e.auth.getBool('verified')) throw new ForbiddenError();
    const { pages, tags } = e.requestInfo().body;
    if (
      !Array.isArray(pages) ||
      !Array.isArray(tags) ||
      !pages.length ||
      !tags.length ||
      pages.length * tags.length > 2000
    )
      throw new BadRequestError('Choose up to 2,000 page and tag pairs.');
    const user = e.auth.id;
    e.app.runInTransaction(tx => {
      const rows = arrayOf(new DynamicModel({ page: '', tag: '', existing: '' }));
      tx.db()
        .newQuery(
          `SELECT p.id AS page,t.id AS tag,coalesce(l.id,'') AS existing
      FROM coloring_pages p JOIN coloring_books b ON b.id=p.book
      JOIN coloring_tags t ON t.user=b.user
      LEFT JOIN coloring_page_tags l ON l.page=p.id AND l.tag=t.id
      WHERE b.user={:user} AND p.id IN (SELECT value FROM json_each({:pages}))
        AND t.id IN (SELECT value FROM json_each({:tags}))`
        )
        .bind({ user, pages: JSON.stringify(pages), tags: JSON.stringify(tags) })
        .all(rows);
      if (rows.length !== pages.length * tags.length)
        throw new BadRequestError('Invalid pages or tags.');
      const collection = tx.findCollectionByNameOrId('coloring_page_tags');
      for (const row of rows) {
        if (row.existing) continue;
        const link = new Record(collection);
        link.set('page', row.page);
        link.set('tag', row.tag);
        if (e.requestInfo().body.archiveRestore === true) link.set('og_archive_restore', true);
        tx.save(link);
      }
    });
    return e.json(200, { saved: true });
  },
  $apis.requireAuth('users')
);

routerAdd(
  'GET',
  '/api/og/tag-restore',
  e => {
    if (!e.auth.getBool('verified')) throw new ForbiddenError();
    e.app.findCollectionByNameOrId('coloring_page_tags');
    const fields = e.app.findCollectionByNameOrId('craft_collections').fields;
    return e.json(200, {
      supported: !!(fields.getByName('auto_page_tag') && fields.getByName('auto_project_tag')),
    });
  },
  $apis.requireAuth('users')
);
