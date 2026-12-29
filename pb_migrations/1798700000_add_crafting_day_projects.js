migrate(
  app => {
    const marks = app.findCollectionByNameOrId('crafting_day_marks');
    console.log('Existing crafting days without a craft:', app.countRecords(marks));
    marks.fields.add(
      new Field({
        id: 'select_day_craft',
        name: 'craft',
        type: 'select',
        maxSelect: 1,
        values: ['diamond', 'coloring'],
      })
    );
    for (const [name, target] of [
      ['projects', 'projects'],
      ['pages', 'coloring_pages'],
    ]) {
      marks.fields.add(
        new Field({
          id: 'relation_day_' + name,
          name,
          type: 'relation',
          maxSelect: 10000,
          collectionId: app.findCollectionByNameOrId(target).id,
          cascadeDelete: false,
        })
      );
    }
    marks.indexes = [
      'CREATE UNIQUE INDEX idx_crafting_day_marks_user_day_craft ON crafting_day_marks (user, day, craft)',
    ];
    marks.updateRule = marks.createRule;
    app.save(marks);
  },
  app => {
    const marks = app.findCollectionByNameOrId('crafting_day_marks');
    if (app.findRecordsByFilter(marks, 'craft != ""', '', 1, 0).length) {
      throw new Error('Removing crafts would discard saved crafting days.');
    }
    for (const name of ['craft', 'projects', 'pages']) marks.fields.removeByName(name);
    marks.indexes = [
      'CREATE UNIQUE INDEX idx_crafting_day_marks_user_day ON crafting_day_marks (user, day)',
    ];
    marks.updateRule = null;
    app.save(marks);
  }
);
