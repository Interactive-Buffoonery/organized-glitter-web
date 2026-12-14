/// <reference path="../pb_data/types.d.ts" />
const OWNER = '@request.auth.verified = true && user = @request.auth.id';
const OWNED_PROJECT = `${OWNER} && project.user = @request.auth.id`;

migrate(
  app => {
    const entries = new Collection({
      name: 'time_entries',
      id: 'pbc_1797100101',
      type: 'base',
      system: false,
      fields: [
        {
          autogeneratePattern: '[a-z0-9]{15}',
          id: 'text_time_entries_id',
          max: 15,
          min: 15,
          name: 'id',
          pattern: '^[a-z0-9]+$',
          primaryKey: true,
          required: true,
          system: true,
          type: 'text',
        },
        {
          id: 'relation_time_entries_user',
          name: 'user',
          type: 'relation',
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
          collectionId: '_pb_users_auth_',
        },
        {
          id: 'relation_time_entries_project',
          name: 'project',
          type: 'relation',
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
          collectionId: 'pbc_484305853',
        },
        { id: 'date_time_entries_started_at', name: 'started_at', type: 'date' },
        { id: 'date_time_entries_ended_at', name: 'ended_at', type: 'date' },
        {
          id: 'number_time_entries_minutes',
          name: 'minutes',
          type: 'number',
          min: 0,
          max: null,
          onlyInt: true,
        },
        { id: 'text_time_entries_note', name: 'note', type: 'text', max: 5000 },
        {
          id: 'autodate_time_entries_created',
          name: 'created',
          type: 'autodate',
          onCreate: true,
          onUpdate: false,
        },
        {
          id: 'autodate_time_entries_updated',
          name: 'updated',
          type: 'autodate',
          onCreate: true,
          onUpdate: true,
        },
      ],
      indexes: [
        'CREATE INDEX idx_time_entries_project ON time_entries (project)',
        'CREATE INDEX idx_time_entries_user_project ON time_entries (user, project)',
      ],
      listRule: OWNED_PROJECT,
      viewRule: OWNED_PROJECT,
      createRule: OWNED_PROJECT,
      updateRule: `${OWNED_PROJECT} && @request.body.user:changed = false && (@request.body.project:changed = false || @request.body.project.user = @request.auth.id)`,
      deleteRule: OWNED_PROJECT,
    });
    return app.save(entries);
  },
  app => {
    const entries = app.findCollectionByNameOrId('time_entries');
    if (app.countRecords(entries) > 0)
      throw new Error('Refusing destructive rollback: time_entries contains saved user work.');
    return app.delete(entries);
  }
);
