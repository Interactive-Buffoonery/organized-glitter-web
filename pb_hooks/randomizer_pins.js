function validPins(keys) {
  return (
    Array.isArray(keys) &&
    keys.every(
      key =>
        typeof key === 'string' &&
        /^(diamond_project|coloring_page|coloring_book):[a-zA-Z0-9_-]+$/.test(key)
    ) &&
    new Set(keys).size === keys.length
  );
}

function legacyPins(legacy) {
  if (!legacy || legacy.version !== 1 || !legacy.targets) return [];
  const picks = ['diamond', 'coloring-book', 'coloring-page']
    .map(mode => legacy.targets[mode])
    .filter(pick => pick && typeof pick.id === 'string' && typeof pick.savedAt === 'string')
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .map(pick => pick.targetType + ':' + pick.id)
    .filter(key => validPins([key]));
  return [...new Set(picks)];
}

function readPins(app, user) {
  const collection = app.findCollectionByNameOrId('user_dashboard_settings');
  if (!collection.fields.getByName('randomizer_pins'))
    throw new ApiError(503, 'Next up unavailable.');
  const rows = app.findRecordsByFilter('user_dashboard_settings', 'user = {:user}', '', 1, 0, {
    user,
  });
  const settings = rows[0] || new Record(collection);
  if (!rows.length) settings.set('user', user);
  const saved = JSON.parse(settings.getString('randomizer_pins') || 'null');
  const pins =
    saved === null
      ? legacyPins(JSON.parse(settings.getString('randomizer_next_up') || 'null'))
      : saved;
  if (!validPins(pins)) throw new ApiError(409, 'Invalid Next up order.');
  return { settings, pins };
}

module.exports = { readPins, validPins };
