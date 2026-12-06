/// <reference path="../pb_data/types.d.ts" />
// A page keeps one strip reference (the printed color strip) and one swatch
// reference (the user's own swatch sheet). Existing references are strips.
const PAGE_INDEX =
  'CREATE UNIQUE INDEX idx_color_reference_page ON coloring_page_color_references (page)';
const PAGE_KIND_INDEX =
  'CREATE UNIQUE INDEX idx_color_reference_page_kind ON coloring_page_color_references (page, kind)';

migrate(
  app => {
    let collection = app.findCollectionByNameOrId('coloring_page_color_references');
    if (!collection.fields.getByName('kind')) {
      collection.fields.add(
        new Field({
          help: '',
          hidden: false,
          id: 'select_color_reference_kind',
          maxSelect: 1,
          name: 'kind',
          presentable: false,
          required: false,
          system: false,
          type: 'select',
          values: ['strip', 'swatch'],
        })
      );
      app.save(collection);
    }
    app
      .db()
      .newQuery(
        "UPDATE coloring_page_color_references SET kind = 'strip' WHERE COALESCE(kind, '') = ''"
      )
      .execute();
    collection = app.findCollectionByNameOrId('coloring_page_color_references');
    collection.fields.getByName('kind').required = true;
    collection.indexes = collection.indexes
      .filter(index => !/idx_color_reference_page\b/.test(index))
      .concat([PAGE_KIND_INDEX]);
    return app.save(collection);
  },
  app => {
    if (
      app.findRecordsByFilter('coloring_page_color_references', 'kind = "swatch"', '', 1, 0).length
    )
      throw new Error('Refusing rollback while swatch photo references exist.');
    const collection = app.findCollectionByNameOrId('coloring_page_color_references');
    collection.indexes = collection.indexes
      .filter(index => !/idx_color_reference_page_kind\b/.test(index))
      .concat([PAGE_INDEX]);
    collection.fields.removeByName('kind');
    return app.save(collection);
  }
);
