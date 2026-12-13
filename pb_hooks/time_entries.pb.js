/// <reference path="../pb_data/types.d.ts" />

onRecordCreate(e => {
  e.next();
  require(`${__hooks}/time_entries.js`).syncTotal(e.app, e.record.getString('project'));
}, 'time_entries');

onRecordUpdate(e => {
  const previous = e.record.original().getString('project');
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

onRecordUpdate(e => {
  if (e.record.collection().fields.getByName('total_minutes')) {
    e.record.set(
      'total_minutes',
      require(`${__hooks}/time_entries.js`).totalMinutes(e.app, e.record.id)
    );
  }
  e.next();
}, 'projects');
