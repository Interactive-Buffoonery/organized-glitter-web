const parseVerticalEnabled = function (raw) {
  if (raw === null || raw === undefined || raw === '' || raw === 'null') {
    return null;
  }

  if (Array.isArray(raw)) {
    let text = '';
    for (let i = 0; i < raw.length; i += 1) {
      text += String.fromCharCode(raw[i]);
    }
    return parseVerticalEnabled(text);
  }

  if (typeof raw === 'string') {
    try {
      return parseVerticalEnabled(JSON.parse(raw));
    } catch (_err) {
      return null;
    }
  }

  if (typeof raw !== 'object') {
    return null;
  }

  const diamond = raw.diamond_painting;
  const coloring = raw.coloring_books;
  const hasDiamondBoolean = diamond === true || diamond === false;
  const hasColoringBoolean = coloring === true || coloring === false;

  if (!hasDiamondBoolean && !hasColoringBoolean) {
    return null;
  }

  return {
    diamond_painting: diamond === true,
    coloring_books: coloring === true,
  };
};

module.exports = { parseVerticalEnabled };
