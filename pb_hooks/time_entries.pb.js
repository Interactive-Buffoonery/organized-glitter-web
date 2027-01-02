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
  require(`${__hooks}/time_entries.js`).writeEntry(e, 'create');
}, 'time_entries');

onRecordUpdate(e => {
  require(`${__hooks}/time_entries.js`).writeEntry(e, 'update');
}, 'time_entries');

onRecordDelete(e => {
  require(`${__hooks}/time_entries.js`).writeEntry(e, 'delete');
}, 'time_entries');

// total_minutes is derived: a full-record save from a client never overwrites it.
onRecordCreate(e => {
  if (e.record.collection().fields.getByName('total_minutes')) e.record.set('total_minutes', 0);
  e.next();
}, 'projects');
