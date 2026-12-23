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

    // One import request per account. 409, not 429: the web app slows every request after a 429.
    const slot = 'gemsflow_busy:' + user;
    let busy = false;
    let mine = 0;
    e.app.store().setFunc(slot, until => {
      const now = Date.now();
      busy = Number(until || 0) > now;
      if (busy) return until;
      mine = now + 10 * 60 * 1000;
      return mine;
    });
    if (busy) throw new ApiError(409, 'Another import is running.');

    let result;
    let worked = 0;
    try {
      e.app.runInTransaction(app => {
        const began = Date.now();
        try {
          result = require(`${__hooks}/gemsflow.js`).run(app, user, action, data, files);
        } finally {
          worked = Date.now() - began;
        }
      });
    } finally {
      // After a big kit the account waits three times as long as the work took, so others get a
      // turn. Rows are counted, not timed, so a slow server never pauses normal kits.
      const rows = [
        data.kitColors,
        data.timeEntries,
        data.pending,
        data.fields?.tags,
        data.removed,
      ];
      const size = rows.reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
      const next = size > 300 ? Date.now() + worked * 3 : 0;
      e.app.store().setFunc(slot, until => (Number(until) === mine ? next : until));
    }
    return e.json(200, result);
  },
  $apis.requireAuth('users'),
  $apis.bodyLimit(67108864)
);
