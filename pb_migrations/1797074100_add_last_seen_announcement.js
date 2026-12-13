migrate(
  app => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_');
    if (users.fields.getByName('last_seen_announcement')) return;
    users.fields.add(
      new Field({
        id: 'text_last_seen_announcement',
        name: 'last_seen_announcement',
        type: 'text',
        max: 64,
      })
    );
    app.save(users);
  },
  () => {
    throw new Error(
      'Refusing destructive rollback: removing announcement history would lose dismissals.'
    );
  }
);
