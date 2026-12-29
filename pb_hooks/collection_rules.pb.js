/// <reference path="../pb_data/types.d.ts" />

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
