/// <reference path="../pb_data/types.d.ts" />
// A preview 640px wide for the swatch photo tiles in the color key.
migrate(
  app => {
    const collection = app.findCollectionByNameOrId('coloring_page_color_references');
    const field = collection.fields.getByName('photos');
    field.thumbs = ['320x320f', '0x240', '640x0'];
    return app.save(collection);
  },
  app => {
    const collection = app.findCollectionByNameOrId('coloring_page_color_references');
    const field = collection.fields.getByName('photos');
    field.thumbs = ['320x320f', '0x240'];
    return app.save(collection);
  }
);
