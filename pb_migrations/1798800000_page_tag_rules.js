/// <reference path="../pb_data/types.d.ts" />

migrate(
  app => {
    const parent = app.findCollectionByNameOrId('craft_collections');
    for (const [name, table] of [
      ['auto_project_tag', 'tags'],
      ['auto_page_tag', 'coloring_tags'],
    ]) {
      if (!parent.fields.getByName(name))
        parent.fields.add(
          new RelationField({
            name,
            id: 'rel_' + name,
            collectionId: app.findCollectionByNameOrId(table).id,
            maxSelect: 1,
          })
        );
    }
    app.save(parent);
    try {
      app.findCollectionByNameOrId('coloring_page_tags');
      return;
    } catch {
      // Fresh installs can already include the join in the imported schema.
    }
    const owner = '@request.auth.verified = true && page.book.user = @request.auth.id';
    app.save(
      new Collection({
        name: 'coloring_page_tags',
        id: 'pbc_1798800000',
        type: 'base',
        listRule: owner,
        viewRule: owner,
        deleteRule: owner,
        updateRule: null,
        createRule: owner + ' && tag.user = @request.auth.id',
        fields: [
          ['page', 'coloring_pages'],
          ['tag', 'coloring_tags'],
        ].map(([name, table]) => ({
          name,
          id: 'relation_' + name,
          type: 'relation',
          collectionId: app.findCollectionByNameOrId(table).id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        })),
        indexes: [
          'CREATE UNIQUE INDEX idx_page_tag_pair ON coloring_page_tags (page, tag)',
          'CREATE INDEX idx_page_tag_reverse ON coloring_page_tags (tag, page)',
        ],
      })
    );
  },
  () => {
    throw new Error('Removing page tags would discard saved user work.');
  }
);
