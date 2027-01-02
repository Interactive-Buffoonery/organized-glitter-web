import assert from 'node:assert/strict';

export async function checkKitTracking(account, kit) {
  const owner = await account('kit-tracker');
  const project = await kit(owner);
  const projects = owner.client.collection('projects');
  const entries = owner.client.collection('time_entries');
  const parent = { user: owner.id, project: project.id };
  const read = () => projects.getOne(project.id);
  const guard = row => ({ headers: { 'X-OG-Expected-Revision': String(row.revision) } });
  const conflict = error => error.status === 409;
  const invalid = error => error.status === 400;
  const manual = await entries.create({ ...parent, minutes: 19, note: 'First row' });
  const start = Date.UTC(2027, 0, 1, 15);
  const running = {
    ...parent,
    started_at: new Date(start).toISOString(),
    timer: { start, pausedAt: null, pauses: [], breaks: [] },
  };
  const unfinished = await entries.create({
    ...parent,
    started_at: running.started_at,
    minutes: 7,
  });
  const active = await entries.create(running);
  await assert.rejects(entries.create(running), invalid);
  const other = await account('kit-tracker-neighbor');
  await assert.rejects(
    other.client.collection('time_entries').update(active.id, { minutes: 15 }, guard(active)),
    error => error.status === 403 || error.status === 404
  );
  const paused = await entries.update(
    active.id,
    {
      timer: { ...active.timer, pausedAt: start + 600000 },
    },
    guard(active)
  );
  assert.equal((await entries.getOne(active.id)).timer.pausedAt, start + 600000);
  assert.equal((await read()).total_minutes, 19);
  const saved = await entries.update(
    active.id,
    {
      minutes: 10,
      ended_at: new Date(start + 600000).toISOString(),
    },
    guard(paused)
  );
  await assert.rejects(entries.update(active.id, { minutes: 11 }, guard(paused)), conflict);
  await assert.rejects(entries.delete(active.id, guard(paused)), conflict);
  assert.equal((await read()).total_minutes, 29);
  const restored = await entries.update(saved.id, { minutes: 0, ended_at: '' }, guard(saved));
  assert.equal((await read()).total_minutes, 19);

  const original = await projects.update(project.id, { general_notes: 'Keep this note' });
  const grid = { cols: 4, rows: 6, done: ['D2'] };
  const setGrid = (previous, value) =>
    projects.update(project.id, { canvas_sections: value }, guard(previous));
  const setup = await setGrid(original, grid);
  await assert.rejects(setGrid(original, { ...grid, done: [] }), conflict);
  for (const done of [['D2', 'D2'], ['E2'], ['A7']]) {
    await assert.rejects(setGrid(setup, { ...grid, done }), invalid);
  }
  const replacement = await setGrid(setup, { cols: 26, rows: 40, done: ['Z40'] });
  assert.deepStrictEqual((await read()).canvas_sections.done, ['Z40']);
  await setGrid(replacement, grid);
  const after = await read();
  assert.deepStrictEqual(after.canvas_sections, grid);
  assert.equal(after.general_notes, original.general_notes);
  assert.equal(after.total_minutes, 19);
  assert.deepStrictEqual(await entries.getOne(manual.id), manual);
  assert.deepStrictEqual(await entries.getOne(active.id), restored);
  assert.deepStrictEqual(await entries.getOne(unfinished.id), unfinished);

  // Older clients edit without a revision header. Each write must still advance the revision.
  const edits = await Promise.all(
    [23, 24, 25, 26].map(minutes => entries.update(manual.id, { minutes }))
  );
  const revisions = edits.map(row => row.revision).sort();
  assert.deepStrictEqual(revisions, [1, 2, 3, 4]);
  const latest = await entries.getOne(manual.id);
  assert.equal((await read()).total_minutes, latest.minutes);
  const previous = edits.find(row => row.revision === 3);
  await assert.rejects(entries.update(manual.id, { minutes: 18 }, guard(previous)), conflict);
  console.log('Timer revisions, repeated saves and independent canvas changes passed.');
}
