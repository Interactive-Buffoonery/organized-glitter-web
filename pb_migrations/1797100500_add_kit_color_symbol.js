/// <reference path="../pb_data/types.d.ts" />
migrate(
  app => {
    const colors = app.findCollectionByNameOrId('kit_colors');
    if (colors.fields.getByName('symbol')) return;
    colors.fields.add(
      new Field({ type: 'text', id: 'text_kit_colors_symbol', name: 'symbol', max: 4 })
    );
    app.save(colors);
  },
  app => {
    const colors = app.findCollectionByNameOrId('kit_colors');
    if (app.findRecordsByFilter(colors, 'symbol != ""', '', 1, 0).length)
      throw new Error('Cannot remove saved chart symbols.');
    colors.fields.removeByName('symbol');
    app.save(colors);
  }
);
