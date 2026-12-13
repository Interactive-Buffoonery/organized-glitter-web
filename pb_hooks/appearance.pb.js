/// <reference path="../pb_data/types.d.ts" />

// An empty preference on an existing account still means Berry Cream.
onRecordCreate(e => {
  if (
    e.record.collection().fields.getByName('web_theme_palette') &&
    !e.record.getString('web_theme_palette')
  ) {
    e.record.set('web_theme_palette', 'raspberry-sunrise');
  }
  e.next();
}, 'users');
