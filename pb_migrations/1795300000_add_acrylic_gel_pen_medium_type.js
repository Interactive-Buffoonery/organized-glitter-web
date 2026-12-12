migrate(
  app => {
    const collection = app.findCollectionByNameOrId('coloring_mediums');
    const field = collection.fields.getByName('type');
    if (field.values.includes('acrylic_gel_pen')) return;
    field.values = [...field.values, 'acrylic_gel_pen'];
    return app.save(collection);
  },
  app => {
    if (app.findRecordsByFilter('coloring_mediums', 'type = "acrylic_gel_pen"', '', 1, 0).length)
      throw new Error('Refusing rollback while acrylic gel pen mediums exist.');
    const collection = app.findCollectionByNameOrId('coloring_mediums');
    const field = collection.fields.getByName('type');
    field.values = field.values.filter(value => value !== 'acrylic_gel_pen');
    return app.save(collection);
  }
);
