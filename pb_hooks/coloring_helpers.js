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

module.exports = { updateBookProgress };
