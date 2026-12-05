/// <reference path="../pb_data/types.d.ts" />

migrate(
  app => {
    const collection = app.findCollectionByNameOrId('pbc_484305853');
    collection.fields.add(
      new Field({
        help: '',
        hidden: false,
        id: 'file_projects_album',
        maxSelect: 20,
        maxSize: 10485760,
        mimeTypes: [
          'image/png',
          'image/jpeg',
          'image/gif',
          'image/webp',
          'image/heic',
          'image/heif',
        ],
        name: 'album',
        presentable: false,
        protected: true,
        required: false,
        system: false,
        thumbs: ['200x200'],
        type: 'file',
      })
    );
    return app.save(collection);
  },
  app => {
    const withAlbum = app.findRecordsByFilter('projects', "album != ''", '', 1, 0);
    if (withAlbum.length) {
      throw new Error('Refusing rollback while project album photos exist.');
    }
    const collection = app.findCollectionByNameOrId('pbc_484305853');
    collection.fields.removeByName('album');
    return app.save(collection);
  }
);
