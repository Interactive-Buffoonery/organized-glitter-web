// A running timer has started_at without ended_at and does not count yet.
const SUM = `SELECT COALESCE(SUM(minutes), 0) FROM time_entries
  WHERE project = {:id} AND NOT (started_at != '' AND ended_at = '')`;

function totalMinutes(app, projectId) {
  if (!app.hasTable('time_entries')) return 0;
  const found = new DynamicModel({ total: 0 });
  app.db().newQuery(`SELECT (${SUM}) AS total`).bind({ id: projectId }).one(found);
  return found.total;
}

// Raw SQL so the derived total does not bump revision or updated, like sort proxies.
function syncTotal(app, projectId) {
  if (!projectId) return;
  app
    .db()
    .newQuery(`UPDATE projects SET total_minutes = (${SUM}) WHERE id = {:id}`)
    .bind({ id: projectId })
    .execute();
}

module.exports = { syncTotal, totalMinutes };
