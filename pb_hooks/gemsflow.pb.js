/// <reference path="../pb_data/types.d.ts" />
routerAdd(
  'POST',
  '/api/gemsflow/{operation}',
  e => {
    if (!e.auth.getBool('verified')) throw new ForbiddenError();
    const body = new DynamicModel({ request: '' });
    e.bindBody(body);
    let data;
    try {
      if (body.request.length > 500000) throw new Error();
      data = JSON.parse(body.request);
    } catch {
      throw new BadRequestError('Invalid import request.');
    }
    const action = e.request.pathValue('operation');
    if (
      !data ||
      !['apply', 'undo', 'photo'].includes(action) ||
      typeof data.source !== 'string' ||
      !/^(kit|stock|custom-color)-[a-f0-9]{64}$/.test(data.source) ||
      (action === 'photo' && !data.source.startsWith('kit-')) ||
      typeof data.batch !== 'string' ||
      !/^[a-f0-9]{32}$/.test(data.batch)
    )
      throw new BadRequestError('Invalid import identity.');
    const user = e.auth.id;
    if (data.accountId !== user) throw new ForbiddenError();
    const files = action === 'photo' ? e.findUploadedFiles('photo') : [];
    let result;
    e.app.runInTransaction(app => {
      result = require(`${__hooks}/gemsflow.js`).run(app, user, action, data, files);
    });
    return e.json(200, result);
  },
  $apis.requireAuth('users'),
  $apis.bodyLimit(67108864)
);
