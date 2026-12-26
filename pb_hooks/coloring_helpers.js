function updateBookProgress(app, bookId, now) {
  let book = null;
  try {
    book = app.findRecordById('coloring_books', bookId);
  } catch {
    return;
  }

  const metrics = new DynamicModel({
    totalPages: 0,
    completedPages: 0,
  });

  app
    .db()
    .newQuery(
      `
      SELECT
        COALESCE(cb.total_pages, 0) AS totalPages,
        COALESCE(SUM(CASE WHEN cp.status = 'completed' THEN 1 ELSE 0 END), 0) AS completedPages
      FROM coloring_books cb
      LEFT JOIN coloring_pages cp ON cp.book = cb.id AND cp.page_number <= cb.total_pages
      WHERE cb.id = {:bookId}
      GROUP BY cb.id, cb.total_pages
    `
    )
    .bind({ bookId })
    .one(metrics);

  const totalPages = Number(metrics.totalPages) || 0;
  const completedPages = Number(metrics.completedPages) || 0;
  const completionPercentage =
    totalPages <= 0
      ? 0
      : Math.round(Math.min(100, Math.max(0, (completedPages / totalPages) * 100)));
  book.set('completed_pages', completedPages);
  book.set('completion_percentage', completionPercentage);
  book.set('last_activity_at', now);

  app.save(book);
}

function createMissingPages(app, bookId, totalPages) {
  const pagesCollection = app.findCollectionByNameOrId('coloring_pages');
  const existingPages = app.findRecordsByFilter(
    'coloring_pages',
    'book = {:bookId} && page_number >= 1 && page_number <= {:totalPages}',
    'page_number',
    0,
    0,
    { bookId, totalPages }
  );
  const existingPageNumbers = {};
  for (let i = 0; i < existingPages.length; i += 1) {
    existingPageNumbers[existingPages[i].getInt('page_number')] = true;
  }

  for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
    if (existingPageNumbers[pageNumber] !== true) {
      const page = new Record(pagesCollection);
      page.set('book', bookId);
      page.set('page_number', pageNumber);
      page.set('status', 'not_started');
      app.save(page);
    }
  }
}

module.exports = { updateBookProgress, createMissingPages };
