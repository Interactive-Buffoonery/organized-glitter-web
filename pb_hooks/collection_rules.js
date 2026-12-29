const sources = {
  project: 'project_tags links JOIN projects item ON item.id = links.project',
  page: 'coloring_page_tags links JOIN coloring_pages p ON p.id = links.page JOIN coloring_books item ON item.id = p.book',
};

function matches(kind) {
  return `FROM ${sources[kind]}
    WHERE item.user = {:user} AND links.tag = {:tag}
    AND NOT EXISTS (SELECT 1 FROM craft_collection_${kind}s m
      WHERE m.parent = {:parent} AND m.${kind} = links.${kind})`;
}

function preview(app, kind, params) {
  const row = new DynamicModel({ count: 0 });
  app
    .db()
    .newQuery('SELECT COUNT(*) AS count ' + matches(kind))
    .bind(params)
    .one(row);
  return row.count;
}

function apply(e, creating) {
  const record = e.record;
  const parent = record.collection().name === 'craft_collections';
  const kinds = parent
    ? ['project', 'page']
    : [record.collection().name === 'project_tags' ? 'project' : 'page'];
  const changes = kinds.filter(kind => {
    const field = parent ? 'auto_' + kind + '_tag' : 'tag';
    return (
      record.getString(field) &&
      (creating ||
        record.getString(field) !== record.original().getString(field) ||
        (!parent && record.getString(kind) !== record.original().getString(kind)))
    );
  });
  if (!changes.length) return e.next();
  const app = e.app;
  app.runInTransaction(tx => {
    e.app = tx;
    try {
      for (const kind of changes) {
        if (!parent) continue;
        const tag = tx.findRecordById(
          kind === 'project' ? 'tags' : 'coloring_tags',
          record.getString('auto_' + kind + '_tag')
        );
        if (tag.getString('user') !== record.getString('user'))
          throw new BadRequestError('Invalid collection tag.');
      }
      e.next();
      if (creating && record.getBool('og_archive_restore')) return;
      for (const kind of changes) {
        const insert = `INSERT INTO craft_collection_${kind}s (id,parent,${kind},created,updated)
          SELECT substr(lower(hex(randomblob(8))),1,15)`;
        const now = "strftime('%Y-%m-%d %H:%M:%fZ','now')";
        const query = parent
          ? `${insert}, {:parent}, links.${kind}, ${now}, ${now} ${matches(kind)}`
          : `${insert}, c.id, links.${kind}, ${now}, ${now} FROM ${sources[kind]}
             JOIN craft_collections c ON c.user=item.user AND c.auto_${kind}_tag=links.tag
             WHERE links.id={:id} ON CONFLICT(parent,${kind}) DO NOTHING`;
        tx.db()
          .newQuery(query)
          .bind(
            parent
              ? {
                  user: record.getString('user'),
                  parent: record.id,
                  tag: record.getString('auto_' + kind + '_tag'),
                }
              : { id: record.id }
          )
          .execute();
      }
    } finally {
      e.app = app;
    }
  });
}
module.exports = { apply, preview };
