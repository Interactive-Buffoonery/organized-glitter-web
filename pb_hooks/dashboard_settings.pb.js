onRecordCreate(e => {
  const parseVerticalEnabled = function (raw) {
    if (raw === null || raw === undefined || raw === '' || raw === 'null') {
      return null;
    }

    if (Array.isArray(raw)) {
      let text = '';
      for (let i = 0; i < raw.length; i += 1) {
        text += String.fromCharCode(raw[i]);
      }
      return parseVerticalEnabled(text);
    }

    if (typeof raw === 'string') {
      try {
        return parseVerticalEnabled(JSON.parse(raw));
      } catch (_err) {
        return null;
      }
    }

    if (typeof raw !== 'object') {
      return null;
    }

    const diamond = raw.diamond_painting;
    const coloring = raw.coloring_books;
    const hasDiamondBoolean = diamond === true || diamond === false;
    const hasColoringBoolean = coloring === true || coloring === false;

    if (!hasDiamondBoolean && !hasColoringBoolean) {
      return null;
    }

    return {
      diamond_painting: diamond === true,
      coloring_books: coloring === true,
    };
  };

  const current = parseVerticalEnabled(e.record.get('vertical_enabled'));

  if (current === null) {
    e.record.set(
      'vertical_enabled',
      JSON.stringify({ diamond_painting: true, coloring_books: false })
    );
  } else if (current.diamond_painting !== true && current.coloring_books !== true) {
    throw new BadRequestError('At least one hobby vertical must be enabled.', {
      vertical_enabled: 'At least one of diamond_painting or coloring_books must be true.',
    });
  }

  e.next();
}, 'user_dashboard_settings');

onRecordUpdate(e => {
  const parseVerticalEnabled = function (raw) {
    if (raw === null || raw === undefined || raw === '' || raw === 'null') {
      return null;
    }

    if (Array.isArray(raw)) {
      let text = '';
      for (let i = 0; i < raw.length; i += 1) {
        text += String.fromCharCode(raw[i]);
      }
      return parseVerticalEnabled(text);
    }

    if (typeof raw === 'string') {
      try {
        return parseVerticalEnabled(JSON.parse(raw));
      } catch (_err) {
        return null;
      }
    }

    if (typeof raw !== 'object') {
      return null;
    }

    const diamond = raw.diamond_painting;
    const coloring = raw.coloring_books;
    const hasDiamondBoolean = diamond === true || diamond === false;
    const hasColoringBoolean = coloring === true || coloring === false;

    if (!hasDiamondBoolean && !hasColoringBoolean) {
      return null;
    }

    return {
      diamond_painting: diamond === true,
      coloring_books: coloring === true,
    };
  };

  const next = parseVerticalEnabled(e.record.get('vertical_enabled'));

  if (next !== null && next.diamond_painting !== true && next.coloring_books !== true) {
    throw new BadRequestError('At least one hobby vertical must be enabled.', {
      vertical_enabled: 'At least one of diamond_painting or coloring_books must be true.',
    });
  }

  e.next();
}, 'user_dashboard_settings');

routerAdd(
  'POST',
  '/api/home/pins',
  e => {
    if (!e.auth.getBool('verified')) throw new ForbiddenError();
    const { previous, next } = e.requestInfo().body;
    const valid = keys =>
      Array.isArray(keys) &&
      keys.every(
        key =>
          typeof key === 'string' && /^(diamond-project|coloring-page)-[a-zA-Z0-9_-]+$/.test(key)
      ) &&
      new Set(keys).size === keys.length;
    if (!valid(previous) || !valid(next)) throw new BadRequestError('Invalid Home pins.');
    e.app.runInTransaction(app => {
      const collection = app.findCollectionByNameOrId('user_dashboard_settings');
      if (!collection.fields.getByName('home_pins'))
        throw new ApiError(503, 'Home pins unavailable.');
      const rows = app.findRecordsByFilter('user_dashboard_settings', 'user = {:user}', '', 1, 0, {
        user: e.auth.id,
      });
      const settings = rows[0] || new Record(collection);
      const saved = JSON.parse(settings.getString('home_pins') || 'null') || [];
      if (JSON.stringify(saved) !== JSON.stringify(previous)) {
        throw new ApiError(409, 'Home pins changed on another device.');
      }
      if (!rows.length) settings.set('user', e.auth.id);
      settings.set('home_pins', JSON.stringify(next));
      app.save(settings);
    });
    return e.json(200, { pins: next });
  },
  $apis.requireAuth('users'),
  $apis.bodyLimit(210000)
);

routerAdd(
  'GET',
  '/api/randomizer/pins',
  e => {
    if (!e.auth.getBool('verified')) throw new ForbiddenError();
    const { readPins } = require(`${__hooks}/randomizer_pins.js`);
    const { pins } = readPins(e.app, e.auth.id);
    return e.json(200, { pins });
  },
  $apis.requireAuth('users')
);

routerAdd(
  'POST',
  '/api/randomizer/pins',
  e => {
    if (!e.auth.getBool('verified')) throw new ForbiddenError();
    const { previous, next } = e.requestInfo().body;
    const { readPins, validPins } = require(`${__hooks}/randomizer_pins.js`);
    if (!validPins(previous) || !validPins(next))
      throw new BadRequestError('Invalid Next up pins.');
    e.app.runInTransaction(app => {
      const { settings, pins } = readPins(app, e.auth.id);
      if (JSON.stringify(pins) !== JSON.stringify(previous)) {
        throw new ApiError(409, 'Next up changed on another device.');
      }
      settings.set('randomizer_pins', JSON.stringify(next));
      app.save(settings);
    });
    return e.json(200, { pins: next });
  },
  $apis.requireAuth('users'),
  $apis.bodyLimit(210000)
);
