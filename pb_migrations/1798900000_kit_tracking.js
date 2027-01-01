/// <reference path="../pb_data/types.d.ts" />

// Existing imports can include unfinished rows without timer metadata.
const activeTimerIndex =
  "CREATE UNIQUE INDEX idx_active_kit_timer ON time_entries (project) WHERE started_at != '' AND ended_at = '' AND timer IS NOT NULL AND timer != 'null'";

migrate(
  app => {
    const projects = app.findCollectionByNameOrId('projects');
    projects.fields.add(
      new Field({
        id: 'json1798900000',
        name: 'canvas_sections',
        type: 'json',
        maxSize: 16384,
      })
    );
    app.save(projects);

    const entries = app.findCollectionByNameOrId('time_entries');
    entries.fields.add(
      new Field({
        id: 'json1798900001',
        name: 'timer',
        type: 'json',
        maxSize: 131072,
      })
    );
    entries.fields.add(
      new Field({
        id: 'number1798900002',
        name: 'revision',
        type: 'number',
        onlyInt: true,
        min: 0,
      })
    );
    entries.indexes = [...entries.indexes, activeTimerIndex];
    app.save(entries);
  },
  () => {
    throw new Error('Removing timers and canvas sections would discard saved work.');
  }
);
