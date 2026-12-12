/// <reference path="../pb_data/types.d.ts" />

routerAdd(
  'POST',
  '/api/detail/{kind}/{id}/progress-photo',
  e => {
    if (!e.auth.getBool('verified')) {
      throw new ForbiddenError('Email verification is required.');
    }

    const kind = e.request.pathValue('kind');
    if (kind !== 'kit' && kind !== 'page') {
      throw new BadRequestError('Invalid detail kind.');
    }
    const { noteId, filename, expectedPhoto } = e.requestInfo().body;
    if (
      typeof noteId !== 'string' ||
      noteId === '' ||
      typeof filename !== 'string' ||
      filename === '' ||
      typeof expectedPhoto !== 'string'
    ) {
      throw new BadRequestError('Choose a progress photo and provide the current main photo.');
    }

    const kit = kind === 'kit';
    const id = e.request.pathValue('id');
    let result;
    e.app.runInTransaction(txApp => {
      const destination = txApp.findRecordById(kit ? 'projects' : 'coloring_pages', id);
      const owner = kit
        ? destination.getString('user')
        : txApp.findRecordById('coloring_books', destination.getString('book')).getString('user');
      if (owner !== e.auth.id) throw new ForbiddenError();

      const source = txApp.findRecordById(
        kit ? 'progress_notes' : 'coloring_page_progress_notes',
        noteId
      );
      if (
        source.getString(kit ? 'project' : 'page') !== id ||
        (!kit && source.getString('user') !== owner)
      ) {
        throw new ForbiddenError();
      }
      if (source.getString('image') !== filename) {
        throw new ApiError(409, 'The progress photo changed. Refresh and try again.');
      }

      const gallery = destination.getStringSlice(kit ? 'album' : 'photos') || [];
      const currentPhoto = kit ? destination.getString('image') : gallery[0] || '';
      if (currentPhoto !== expectedPhoto) {
        throw new ApiError(409, 'The main photo changed. Refresh and try again.');
      }
      if (kit && currentPhoto && gallery.length >= 20) {
        throw new ApiError(409, 'The kit album is full.');
      }
      if (!kit && gallery.length >= 99) {
        throw new ApiError(409, 'The page photo gallery is full.');
      }

      const filesystem = txApp.newFilesystem();
      const copyFile = (record, name) => {
        try {
          return filesystem.getReuploadableFile(`${record.baseFilesPath()}/${name}`, false);
        } catch (_error) {
          throw new ApiError(409, 'The photo file is no longer available.');
        }
      };
      try {
        const selected = copyFile(source, filename);
        if (kit) {
          if (currentPhoto) destination.set('album+', [copyFile(destination, currentPhoto)]);
          destination.set('image', selected);
        } else {
          destination.set('+photos', [selected]);
        }
        txApp.save(destination);
        result = destination.publicExport();
      } finally {
        filesystem.close();
      }
    });
    return e.json(200, result);
  },
  $apis.requireAuth('users'),
  $apis.bodyLimit(4096),
  e => require(`${__hooks}/crafting_activity.js`).afterRoute(e)
);
