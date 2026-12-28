/// <reference path="../pb_data/types.d.ts" />

onRecordDelete(e => {
  const originalApp = e.app;
  try {
    originalApp.runInTransaction(txApp => {
      e.app = txApp;
      const params = { project: e.record.id };
      // The kit's total disappears with it. Skip per-session recalculation.
      txApp
        .db()
        .newQuery('DELETE FROM time_entries WHERE project = {:project}')
        .bind(params)
        .execute();
      // Leave photo notes to PocketBase so it removes their files after commit.
      txApp
        .db()
        .newQuery("DELETE FROM progress_notes WHERE project = {:project} AND image = ''")
        .bind(params)
        .execute();
      e.next();
    });
  } finally {
    e.app = originalApp;
  }
}, 'projects');
