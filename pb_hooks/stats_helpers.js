function yearBounds(value) {
  const requestedYear = Number(value);
  const year =
    Number.isInteger(requestedYear) && requestedYear >= 1900 && requestedYear <= 2100
      ? requestedYear
      : new Date().getFullYear();
  const yearStart = `${year}-01-01`;
  const nextYearStart = `${year + 1}-01-01`;
  return { year, yearStart, nextYearStart, previousYearStart: `${year - 1}-01-01` };
}

function completionMonths(rows, previousRows) {
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ].map((label, index) => ({
    month: index + 1,
    label,
    count: 0,
    previousYearCount: 0,
    previousYearDelta: 0,
    averageCompletionDays: null,
  }));

  for (const row of rows) {
    const month = Number(row.month);
    if (month >= 1 && month <= 12) {
      months[month - 1].count = Number(row.total) || 0;
      months[month - 1].averageCompletionDays =
        Number(row.averageCompletionCount) > 0
          ? Math.round(Number(row.averageCompletionDays) * 10) / 10
          : null;
    }
  }

  for (const row of previousRows) {
    const month = Number(row.month);
    if (month >= 1 && month <= 12) {
      months[month - 1].previousYearCount = Number(row.total) || 0;
    }
  }

  for (const month of months) {
    month.previousYearDelta = month.count - month.previousYearCount;
  }

  return months;
}

function countsById(rows) {
  const counts = {};
  for (const row of rows) {
    counts[row.id] = Number(row.total) || 0;
  }

  return counts;
}

module.exports = { yearBounds, completionMonths, countsById };
