/// <reference path="../pb_data/types.d.ts" />

// Reports server-side request failures to PostHog and always re-throws the
// original error. PocketBase 0.43 sends a crashing record hook to the client
// as a 400 with no field data and keeps the cause in `rawData()`. Validation
// failures carry field data and hook BadRequestErrors carry no cause, so
// neither is reported. Record `After*Error` hooks also fire for every failed
// save, so they are not used: the request is reported here once.
routerUse(e => {
  let failure = null;
  try {
    e.next();
    if (e.status() >= 500) failure = { status: e.status(), cause: null };
  } catch (error) {
    try {
      const api =
        error && error.value && typeof error.value.status === 'number' ? error.value : null;
      // A plain JS throw from a custom route arrives unwrapped and is sent as a 400.
      const status = api ? api.status : 400;
      const cause = api ? api.rawData() : error;
      const fieldErrors = Boolean(api && api.data && Object.keys(api.data).length);
      if (status >= 500 || (status === 400 && cause && !fieldErrors)) {
        failure = { status, cause: cause || error };
      }
    } catch (_) {}
    throw error;
  } finally {
    if (failure) {
      try {
        const reporter = require(`${__hooks}/posthog_reporter.js`);
        reporter.report(e.app, 'server_request_failed', {
          route: e.request.pattern,
          collection: e.request.pathValue('collection') || undefined,
          status: failure.status,
          error_class: reporter.errorClass(failure.cause),
        });
      } catch (_) {}
    }
  }
});
