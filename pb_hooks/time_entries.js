// A running timer has started_at without ended_at and does not count yet.
const SUM = `SELECT COALESCE(SUM(minutes), 0) FROM time_entries
  WHERE project = {:id} AND NOT (started_at != '' AND ended_at = '')`;

// Raw SQL so the derived total does not bump revision or updated, like sort proxies.
function syncTotal(app, projectId) {
  if (!projectId) return;
  app
    .db()
    .newQuery(`UPDATE projects SET total_minutes = (${SUM}) WHERE id = {:id}`)
    .bind({ id: projectId })
    .execute();
}

function writeEntry(e, action) {
  const originalApp = e.app;
  originalApp.runInTransaction(tx => {
    e.app = tx;
    try {
      const current = action === 'create' ? null : tx.findRecordById('time_entries', e.record.id);
      if (action === 'create') e.record.set('revision', 0);
      if (action === 'update') {
        // Legacy requests may have loaded the record before another write committed.
        const revision = current.getInt('revision');
        if (!Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER)
          throw new ApiError(409, 'This session has an invalid revision.');
        e.record.set('revision', revision + 1);
      }
      e.next();
      const project = e.record.getString('project');
      syncTotal(tx, project);
      const previous = current?.getString('project');
      if (previous && previous !== project) syncTotal(tx, previous);
    } finally {
      e.app = originalApp;
    }
  });
}

function guardEntry(e) {
  const expected = e.requestInfo().headers.x_og_expected_revision;
  if (!expected) {
    e.next();
    return;
  }
  if (!/^(0|[1-9][0-9]*)$/.test(expected) || !Number.isSafeInteger(Number(expected))) {
    throw new BadRequestError('Invalid expected revision.');
  }
  const originalApp = e.app;
  originalApp.runInTransaction(tx => {
    e.app = tx;
    try {
      const current = tx.findRecordById('time_entries', e.record.id);
      if (!e.auth || current.getString('user') !== e.auth.id) throw new ForbiddenError();
      if (current.getInt('revision') !== Number(expected)) {
        throw new ApiError(409, 'This session changed elsewhere.');
      }
      e.next();
    } finally {
      e.app = originalApp;
    }
  });
}

function validateGrid(record) {
  const grid = JSON.parse(record.getString('canvas_sections') || 'null');
  if (grid === null) return;
  const { cols, rows, done } = grid;
  if (
    !Number.isInteger(cols) ||
    cols < 1 ||
    cols > 26 ||
    !Number.isInteger(rows) ||
    rows < 1 ||
    rows > 40 ||
    !Array.isArray(done) ||
    done.length > cols * rows ||
    new Set(done).size !== done.length ||
    !done.every(
      cell =>
        typeof cell === 'string' &&
        /^[A-Z][1-9][0-9]?$/.test(cell) &&
        cell.charCodeAt(0) - 65 < cols &&
        Number(cell.slice(1)) <= rows
    )
  )
    throw new BadRequestError('Invalid canvas sections.');
}

function validateTimer(record) {
  const timer = JSON.parse(record.getString('timer') || 'null');
  if (timer === null) return;
  const { start, pausedAt, pauses, breaks } = timer;
  const instant = value => Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000;
  const valid = spans =>
    Array.isArray(spans) &&
    spans.every(
      span =>
        Array.isArray(span) &&
        span.length === 2 &&
        span.every(instant) &&
        span[0] >= start &&
        span[0] <= span[1] &&
        (pausedAt === null || span[1] <= pausedAt)
    );
  if (
    !instant(start) ||
    (pausedAt !== null && (!instant(pausedAt) || pausedAt < start)) ||
    !valid(pauses) ||
    !valid(breaks) ||
    (!record.getString('ended_at') && (!record.getString('started_at') || breaks.length)) ||
    (record.getString('ended_at') && pausedAt === null)
  )
    throw new BadRequestError('Invalid timer.');
}

module.exports = { writeEntry, guardEntry, validateGrid, validateTimer };
