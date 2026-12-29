/// <reference path="../pb_data/types.d.ts" />

require(`${__hooks}/record_request_observer.js`);

// Authorization guard for the coloring_pages.mediums relation.
//
// The coloring_pages API rule authorizes writes on book.user == @request.auth.id
// but does NOT validate the targets of the `mediums` relation. Without this guard
// an authenticated user could attach another user's coloring_mediums record to
// their own page (an IDOR), and the coloring stats join would then disclose the
// foreign medium's name. These request hooks reject any write whose `mediums`
// value references a coloring_mediums record the requester does not own.
//
// Request hooks (onRecord*Request) are used instead of the persistence hooks in
// coloring.pb.js on purpose: they carry the request auth (e.auth) and fire only
// for client API calls, so the internal system saves performed by the metrics
// hooks are never affected.

onRecordCreateRequest(e => {
  const { readRelationIds, requireAuthId, checkMedium } = require(`${__hooks}/medium_ownership.js`);
  const authId = requireAuthId(e);
  const mediumIds = readRelationIds(e.record.get('mediums'));

  if (mediumIds.length > 0) {
    for (let i = 0; i < mediumIds.length; i += 1) {
      const mediumId = mediumIds[i];
      checkMedium(e.app, mediumId, authId);
    }
  }

  e.next();
}, 'coloring_pages');

onRecordUpdateRequest(e => {
  const { readRelationIds, requireAuthId, checkMedium } = require(`${__hooks}/medium_ownership.js`);
  const authId = requireAuthId(e);
  const nextIds = readRelationIds(e.record.get('mediums'));

  // Only newly introduced mediums need an ownership check. Ids already present on
  // the stored record were validated on a prior write, so re-checking them would
  // reject legitimate updates if an allowlisted medium were later edited.
  const previousIds = readRelationIds(e.record.original().get('mediums'));
  const previousLookup = {};
  for (let i = 0; i < previousIds.length; i += 1) {
    previousLookup[previousIds[i]] = true;
  }

  if (nextIds.length > 0) {
    for (let i = 0; i < nextIds.length; i += 1) {
      const mediumId = nextIds[i];
      if (previousLookup[mediumId] === true) {
        continue;
      }

      checkMedium(e.app, mediumId, authId);
    }
  }

  e.next();
}, 'coloring_pages');
