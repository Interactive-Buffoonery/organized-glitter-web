/// <reference path="../pb_data/types.d.ts" />

// Only the production project. Never send credentials to a host supplied by a job.
const project = '166350';

function query(key, sql) {
  const response = $http.send({
    method: 'POST',
    url: 'https://us.posthog.com/api/projects/' + project + '/query/',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: { kind: 'HogQLQuery', query: sql }, refresh: 'force_blocking' }),
    timeout: 15,
  });
  const body = response.json;
  if (
    response.statusCode !== 200 ||
    !body ||
    body.error ||
    body.hasMore ||
    body.is_cached ||
    !Array.isArray(body.results)
  )
    throw new Error('Incomplete lookup');
  return body;
}

function readCounts(body) {
  const row = body.results[0];
  if (
    body.results.length !== 1 ||
    !Array.isArray(row) ||
    row.length !== 2 ||
    !row.every(value => Number.isSafeInteger(value) && value >= 0)
  ) {
    throw new Error('Incomplete counts');
  }
  return row;
}

function checkedIds(ids) {
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 250 ||
    ids.some(id => typeof id !== 'string' || !/^[a-zA-Z0-9_.$:@+-]{1,200}$/.test(id))
  ) {
    throw new Error('Invalid identity');
  }
  return ids;
}

function linkedIds(user, saved, people) {
  const ids = saved ? checkedIds(saved.distinctIds) : [user];
  if (!ids.includes(user) || people.length > 1) throw new Error('Ambiguous identity');
  if (!people.length) return ids;
  const row = people[0];
  if (!Array.isArray(row) || !row[0] || !checkedIds(row[1]).includes(user)) {
    throw new Error('Unexpected profile');
  }
  return checkedIds([...new Set([...ids, ...row[1]])]);
}

function decide({ saved, people, counts, elapsed, distinctIds }, active) {
  const target = { distinctIds, ready: false };
  if (active) return { status: 'blocked', target, error: 'active_account' };
  if (people.length)
    return { status: 'pending', target: { distinctIds, currentIds: people[0][1], ready: true } };
  if (saved && !elapsed) return { status: 'requested', target };
  if (counts[0] || counts[1]) {
    return { status: 'blocked', target, error: 'data_remaining' };
  }
  return { status: 'completed', target: null };
}

function inspect(job, key, now, saved) {
  const user = job.getString('user_id');
  const requested = job.getString('posthog_requested_at');
  if (
    !saved &&
    (requested ||
      ['requested', 'completed'].includes(job.getString('posthog_status')) ||
      job.getString('last_error') === 'missing_history')
  ) {
    return { error: 'missing_history' };
  }
  if (
    saved &&
    ((saved.projectId && String(saved.projectId) !== project) ||
      (saved.host && saved.host !== 'https://us.posthog.com'))
  ) {
    throw new Error('Unverified history');
  }
  const ids = checkedIds(saved ? saved.distinctIds : [user]);
  const list = ids.map(id => "'" + id + "'").join(',');
  const people = query(
    key,
    'SELECT person_id, groupUniqArray(distinct_id) FROM person_distinct_ids ' +
      'WHERE person_id IN (SELECT person_id FROM person_distinct_ids WHERE distinct_id IN (' +
      list +
      ')) GROUP BY person_id LIMIT 2'
  ).results;
  const all = linkedIds(user, saved, people);

  const elapsed =
    !!requested && !job.getDateTime('posthog_requested_at').addDate(0, 0, 7).after(now);
  const counts =
    !people.length && (!saved || elapsed)
      ? readCounts(
          query(
            key,
            'SELECT (SELECT count() FROM events WHERE distinct_id IN (' +
              list +
              ')), (SELECT count() FROM session_replay_events WHERE distinct_id IN (' +
              list +
              ') AND is_deleted = 0)'
          )
        )
      : null;
  return { saved, people, counts, elapsed, distinctIds: all };
}

function checkDue(app, key) {
  const now = new DateTime();
  const jobs = app.findRecordsByFilter(
    'account_deletion_jobs',
    '(posthog_status != "completed" || posthog_verified_at = "") && next_attempt <= {:now}',
    'next_attempt,created,id',
    10,
    0,
    { now: now.string() }
  );
  for (const job of jobs) {
    let observation;
    let saved;
    try {
      saved = JSON.parse(job.getString('posthog_target') || 'null');
      observation = inspect(job, key, now, saved);
    } catch (_) {
      // Never log vendor responses, IDs or credentials.
    }
    app.runInTransaction(tx => {
      const current = tx.findRecordById('account_deletion_jobs', job.id);
      if (current.getString('updated') !== job.getString('updated')) return;
      let result = { status: 'blocked', error: observation?.error || 'check_failed' };
      if (observation && !observation.error) {
        const active = tx.countRecords(
          'users',
          $dbx.exp('id IN (SELECT value FROM json_each({:ids}))', {
            ids: JSON.stringify(observation.distinctIds),
          })
        );
        result = decide(observation, active);
      }
      const status = result.status;
      if (
        status === 'pending' &&
        (current.getString('posthog_status') !== 'pending' || !observation.saved?.ready)
      ) {
        current.set('next_alert', now);
      }
      current.set('posthog_status', status);
      current.set('last_error', result.error || '');
      if (result.target !== undefined) current.set('posthog_target', result.target);
      else if (saved?.ready) current.set('posthog_target', { ...saved, ready: false });
      if (status === 'pending') current.set('posthog_requested_at', '');
      if (status === 'requested' && !current.getString('posthog_requested_at')) {
        current.set('posthog_requested_at', now);
      }
      if (status === 'completed') current.set('posthog_verified_at', now);
      current.set(
        'next_attempt',
        status === 'requested'
          ? current.getDateTime('posthog_requested_at').addDate(0, 0, 7)
          : now.addDate(0, 0, 1)
      );
      tx.save(current);
    });
  }
}

module.exports = { checkDue };
