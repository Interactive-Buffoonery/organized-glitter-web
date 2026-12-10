/// <reference path="../pb_data/types.d.ts" />

// Legacy projects that still link another account's company or artist fail
// the projects update rule, so every web save of them is rejected. Unlink
// those relations. The down step is a no-op because restoring foreign links
// would block edits again.
migrate(
  app => {
    for (const [field, collection] of [
      ['company', 'companies'],
      ['artist', 'artists'],
    ]) {
      app
        .db()
        .newQuery(
          `UPDATE projects
           SET ${field} = '', ${field}_name_sort = '', ${field}_sort_order = 1
           WHERE ${field} != ''
             AND NOT EXISTS (
               SELECT 1 FROM ${collection}
               WHERE ${collection}.id = projects.${field} AND ${collection}.user = projects.user
             )`
        )
        .execute();
    }
  },
  () => {}
);
