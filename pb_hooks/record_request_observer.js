/// <reference path="../pb_data/types.d.ts" />

// Reports record API failures to PostHog through posthog_reporter.js. Record
// request hooks are used instead of routerUse so the long-lived realtime
// stream never holds a JS VM. A reporter that fails to load never blocks the
// request.
//
// PocketBase loads hook files in no fixed order and runs same-priority
// handlers in the order they were bound. Every hook file that binds a record
// request hook requires this module first, so the first one to load binds the
// observer ahead of all other record request hooks. require() caches the
// module, so it binds once.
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
