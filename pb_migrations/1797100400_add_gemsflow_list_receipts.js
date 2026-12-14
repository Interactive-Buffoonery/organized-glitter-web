/// <reference path="../pb_data/types.d.ts" />
migrate(
  app => {
    const items = app.findCollectionByNameOrId('gemsflow_import_items');
    items.fields.getByName('project').required = false;
    const source = items.fields.getByName('source');
    source.max = 77;
    source.pattern = '^(kit|stock|custom-color)-[a-f0-9]{64}$';
    for (const [name, collectionId] of [
      ['stock', 'pbc_1797100202'],
      ['color', 'pbc_1797100203'],
    ]) {
      if (!items.fields.getByName(name))
        items.fields.add(
          new Field({
            type: 'relation',
            name,
            id: 'relation_gf_' + name,
            collectionId,
            cascadeDelete: true,
            maxSelect: 1,
          })
        );
    }
    app.save(items);
  },
  app => {
    const items = app.findCollectionByNameOrId('gemsflow_import_items');
    if (app.findRecordsByFilter(items, 'project = ""', '', 1, 0).length)
      throw new Error('Cannot remove active list import history.');
    items.fields.removeByName('stock');
    items.fields.removeByName('color');
    items.fields.getByName('project').required = true;
    const source = items.fields.getByName('source');
    source.max = 68;
    source.pattern = '^kit-[a-f0-9]{64}$';
    app.save(items);
  }
);
