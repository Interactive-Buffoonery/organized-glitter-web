/// <reference path="../pb_data/types.d.ts" />
// Photos of the book's printed color strip, kept apart from the user's swatch photos.
migrate(
  app => {
    const collection = app.findCollectionByNameOrId('coloring_page_color_references');
    collection.fields.addAt(
      4,
      new Field({
        help: '',
        hidden: false,
        id: 'file3815724402',
        maxSelect: 100,
        maxSize: 52428800,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
        name: 'strip_photos',
        presentable: false,
        protected: true,
        required: false,
        system: false,
        thumbs: ['320x320f', '640x0'],
        type: 'file',
      })
    );
    return app.save(collection);
  },
  () => {
    throw new Error(
      'Refusing destructive rollback: rolling back would delete coloring_page_color_references.strip_photos files'
    );
  }
);
