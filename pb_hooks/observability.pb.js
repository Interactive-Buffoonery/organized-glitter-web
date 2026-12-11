/// <reference path="../pb_data/types.d.ts" />

// Reports record API failures to PostHog through posthog_reporter.js. Record
// request hooks are used instead of routerUse so the long-lived realtime
// stream never holds a JS VM. A reporter that fails to load never blocks the
// request.
for (const register of [
  onRecordCreateRequest,
  onRecordUpdateRequest,
  onRecordDeleteRequest,
  onRecordsListRequest,
  onRecordViewRequest,
]) {
  register(e => {
    let observe = null;
    try {
      observe = require(`${__hooks}/posthog_reporter.js`).observeRequest;
    } catch (_) {}
    return observe ? observe(e) : e.next();
  });
}
