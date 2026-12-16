migrate(
  app => {
    const settings = app.findCollectionByNameOrId('user_dashboard_settings');
    if (settings.fields.getByName('home_pins')) return;
    settings.fields.add(
      new Field({
        id: 'json1797300000',
        name: 'home_pins',
        type: 'json',
        maxSize: 100000,
      })
    );
    app.save(settings);
  },
  () => {
    throw new Error('Removing Home pins would discard saved project order.');
  }
);
