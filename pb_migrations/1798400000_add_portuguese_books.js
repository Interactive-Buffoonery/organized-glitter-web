migrate(
  app => {
    const books = app.findCollectionByNameOrId('coloring_books');
    const language = books.fields.getByName('language');
    if (language.values.includes('portuguese')) return;
    const values = [...language.values];
    values.splice(values.indexOf('japanese') + 1, 0, 'portuguese');
    language.values = values;
    return app.save(books);
  },
  app => {
    if (app.findRecordsByFilter('coloring_books', 'language = "portuguese"', '', 1, 0).length)
      throw new Error('Refusing rollback while Portuguese books exist.');
    const books = app.findCollectionByNameOrId('coloring_books');
    const language = books.fields.getByName('language');
    language.values = language.values.filter(value => value !== 'portuguese');
    return app.save(books);
  }
);
