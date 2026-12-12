migrate(
  app => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_');
    const native = users.fields.getByName('theme_palette');
    const values = ['berry-cream', 'lilac-dusk', 'raspberry-sunrise', 'sorbet', 'pool-party'];
    if (native) {
      native.values = [...native.values, ...values.filter(value => !native.values.includes(value))];
    } else {
      users.fields.add(
        new Field({
          id: 'select_theme_palette',
          name: 'theme_palette',
          type: 'select',
          maxSelect: 1,
          values: ['lilac-dusk', 'raspberry-sunrise', 'berry-cream', 'sorbet', 'pool-party'],
        })
      );
    }
    if (!users.fields.getByName('web_theme_palette')) {
      users.fields.add(
        new Field({
          id: 'select_web_palette',
          name: 'web_theme_palette',
          type: 'select',
          maxSelect: 1,
          values,
        })
      );
    }
    app.save(users);
  },
  () => {
    throw new Error(
      'Refusing destructive rollback: removing palette choices would lose saved preferences.'
    );
  }
);
