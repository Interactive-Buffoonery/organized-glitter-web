/// <reference path="../pb_data/types.d.ts" />
// A preview 640px wide for the strip photo tiles in the color key.
migrate(
  app => {
    const collection = app.findCollectionByNameOrId('coloring_page_color_references');
    const field = collection.fields.getByName('photos');
    const thumbs = field.thumbs || [];
    if (!thumbs.includes('640x0')) field.thumbs = [...thumbs, '640x0'];
    return app.save(collection);
  },
  app => {
    const collection = app.findCollectionByNameOrId('coloring_page_color_references');
    const field = collection.fields.getByName('photos');
    field.thumbs = (field.thumbs || []).filter(thumb => thumb !== '640x0');
    return app.save(collection);
  }
);
