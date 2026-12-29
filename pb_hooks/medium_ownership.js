// readRelationIds normalizes the JSVM representation of a multi-relation field
// into a plain array of id strings. PocketBase usually returns an array here,
// but JSON-backed values can arrive as a JSON string or as a byte array, so we
// defensively handle each shape (see the dashboard_settings hook for the same
// byte-array quirk).
const readRelationIds = function (raw) {
  if (raw === null || raw === undefined || raw === '') {
    return [];
  }

  if (Array.isArray(raw)) {
    const looksLikeBytes = raw.length > 0 && typeof raw[0] === 'number';
    if (looksLikeBytes) {
      let text = '';
      for (let i = 0; i < raw.length; i += 1) {
        text += String.fromCharCode(raw[i]);
      }
      return readRelationIds(text);
    }

    const ids = [];
    for (let i = 0; i < raw.length; i += 1) {
      const id = String(raw[i] || '').trim();
      if (id !== '') {
        ids.push(id);
      }
    }
    return ids;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed === '') {
      return [];
    }
    if (trimmed.charAt(0) === '[') {
      try {
        return readRelationIds(JSON.parse(trimmed));
      } catch (_err) {
        return [];
      }
    }
    return [trimmed];
  }

  return [];
};

function requireAuthId(e) {
  const authId = e.auth ? e.auth.getString('id') : '';
  if (authId === '') {
    throw new ForbiddenError('Authentication is required.');
  }
  return authId;
}

function checkMedium(app, mediumId, authId) {
  let medium = null;
  try {
    medium = app.findRecordById('coloring_mediums', mediumId);
  } catch (_err) {
    throw new BadRequestError('Invalid medium reference.', {
      mediums: 'One or more referenced mediums do not exist.',
    });
  }

  if (medium.getString('user') !== authId) {
    throw new BadRequestError('Invalid medium reference.', {
      mediums: 'One or more referenced mediums are not owned by the current user.',
    });
  }
}

module.exports = { readRelationIds, requireAuthId, checkMedium };
