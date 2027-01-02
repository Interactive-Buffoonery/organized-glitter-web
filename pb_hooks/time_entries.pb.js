/// <reference path="../pb_data/types.d.ts" />

require(`${__hooks}/record_request_observer.js`);

onRecordValidate(e => {
  require(`${__hooks}/time_entries.js`).validateTimer(e.record);
  e.next();
}, 'time_entries');

onRecordValidate(e => {
  require(`${__hooks}/time_entries.js`).validateGrid(e.record);
  e.next();
}, 'projects');

onRecordUpdateRequest(e => {
  require(`${__hooks}/time_entries.js`).guardEntry(e);
}, 'time_entries');

onRecordDeleteRequest(e => {
  require(`${__hooks}/time_entries.js`).guardEntry(e);
}, 'time_entries');

onRecordCreate(e => {
  e.record.set('revision', 0);
  e.next();
  require(`${__hooks}/time_entries.js`).syncTotal(e.app, e.record.getString('project'));
}, 'time_entries');

onRecordUpdate(e => {
  const previous = e.record.original().getString('project');
  e.record.set('revision', e.record.original().getInt('revision') + 1);
  e.next();
  const { syncTotal } = require(`${__hooks}/time_entries.js`);
  const current = e.record.getString('project');
  syncTotal(e.app, current);
  if (previous !== current) syncTotal(e.app, previous);
}, 'time_entries');

onRecordDelete(e => {
  e.next();
  require(`${__hooks}/time_entries.js`).syncTotal(e.app, e.record.getString('project'));
}, 'time_entries');

// total_minutes is derived: a full-record save from a client never overwrites it.
onRecordCreate(e => {
  if (e.record.collection().fields.getByName('total_minutes')) e.record.set('total_minutes', 0);
  e.next();
}, 'projects');
