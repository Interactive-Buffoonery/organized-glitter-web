migrate(
  app => {
    const settings = app.findCollectionByNameOrId('user_dashboard_settings');
    if (settings.fields.getByName('randomizer_pins')) return;
    settings.fields.add(
      new Field({
        id: 'json1798600000',
        name: 'randomizer_pins',
        type: 'json',
        maxSize: 100000,
      })
    );
    app.save(settings);
  },
  () => {
    throw new Error('Removing Next up pins would discard saved project order.');
  }
);
