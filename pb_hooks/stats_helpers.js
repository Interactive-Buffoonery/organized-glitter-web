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

function coloringBreakdowns(bookRows, pageRows) {
  const bookStatusBreakdown = {
    wishlist: 0,
    purchased: 0,
    in_stash: 0,
    in_progress: 0,
    completed: 0,
    archived: 0,
    destashed: 0,
  };
  const pageStatusBreakdown = {
    not_started: 0,
    palette_chosen: 0,
    in_progress: 0,
    on_hold: 0,
    completed: 0,
  };

  for (const row of bookRows) {
    if (Object.prototype.hasOwnProperty.call(bookStatusBreakdown, row.status)) {
      bookStatusBreakdown[row.status] = Number(row.total) || 0;
    }
  }

  for (const row of pageRows) {
    if (Object.prototype.hasOwnProperty.call(pageStatusBreakdown, row.status)) {
      pageStatusBreakdown[row.status] = Number(row.total) || 0;
    }
  }

  return { bookStatusBreakdown, pageStatusBreakdown };
}

function topListItems(rows) {
  return Array.from(rows).map(row => ({
    id: row.id,
    label: row.label,
    count: Number(row.total) || 0,
  }));
}

function yearlyCompletions(rows) {
  let cumulativeCount = 0;
  const years = [];
  for (const row of rows) {
    const count = Number(row.total) || 0;
    cumulativeCount += count;
    years.push({
      year: Number(row.year),
      count,
      cumulativeCount,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    total: cumulativeCount,
    years: years.reverse(),
  };
}

const toTopListGroup = (items, total) => {
  const normalizedTotal = Number(total) || 0;
  const visibleTotal = items.reduce((sum, item) => sum + item.count, 0);
  return {
    total: normalizedTotal,
    items,
    otherCount: Math.max(0, normalizedTotal - visibleTotal),
  };
};

module.exports = {
  toTopListGroup,
  yearlyCompletions,
  topListItems,
  coloringBreakdowns,
  yearBounds,
  completionMonths,
  countsById,
};
