/// <reference path="../pb_data/types.d.ts" />

// Server failure signals for PostHog. Callers pass fixed labels only: never
// user or record IDs, emails, record data, URLs or error messages. Reporting
// never throws and does nothing until POSTHOG_PROJECT_KEY is configured.
const ENVIRONMENTS = ['production', 'preview', 'local', 'other'];

// Classes a hook exception can carry. Anything else, including PocketBase's
// own Go errors such as "create rule failure", is not a script exception.
const EXCEPTION_CLASSES = [
  'Error',
  'EvalError',
  'GoError',
  'RangeError',
  'ReferenceError',
  'SyntaxError',
  'TypeError',
  'URIError',
];

function exceptionClass(error) {
  try {
    const match = /^([A-Za-z]{0,40}Error)(?::|$)/.exec(String(error));
    return match && EXCEPTION_CLASSES.includes(match[1]) ? match[1] : null;
  } catch (_) {
    return null;
  }
}

function errorClass(error) {
  return exceptionClass(error) || 'Error';
}

function report(app, event, properties) {
  try {
    const settings = require(`${__hooks}/hook_settings.js`);
    const key = settings.get(app, 'POSTHOG_PROJECT_KEY');
    const host = settings.get(app, 'POSTHOG_HOST') || 'https://us.i.posthog.com';
    if (!key || !/^https?:\/\/[^\s/?#]+$/.test(host)) return false;
    const environment = settings.get(app, 'POSTHOG_ENVIRONMENT');
    const response = $http.send({
      method: 'POST',
      url: `${host}/i/v0/e/`,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: key,
        event,
        distinct_id: 'server',
        properties: Object.assign({}, properties, {
          environment: ENVIRONMENTS.includes(environment) ? environment : 'other',
          $process_person_profile: false,
          $geoip_disable: true,
        }),
      }),
      timeout: 3,
    });
    return response.statusCode >= 200 && response.statusCode < 300;
  } catch (_) {
    return false;
  }
}

// Runs a record API request and reports it when it ends with a 5xx, or with a
// 400 caused by a script exception: PocketBase 0.43 sends a crashing record
// hook to the client as a 400 and keeps the exception in `rawData()`.
// Validation errors, rule denials and hook BadRequestErrors carry no script
// exception, so they are not reported. Always re-throws the original error.
function observeRequest(e) {
  let failure = null;
  try {
    e.next();
    if (e.status() >= 500) failure = { status: e.status(), errorClass: 'Error' };
  } catch (error) {
    try {
      const api =
        error && error.value && typeof error.value.status === 'number' ? error.value : null;
      // ponytail: matches Go error text, the only signal JS gets for the
      // sql.ErrNoRows and fs.ErrNotExist errors PocketBase turns into a 404.
      const notFound =
        !api &&
        /sql: no rows in result set|no such file or directory|file does not exist/.test(
          String(error)
        );
      const status = api ? api.status : notFound ? 404 : 400;
      const thrown = exceptionClass(api ? api.rawData() : error);
      if (status >= 500) failure = { status, errorClass: thrown || 'Error' };
      else if (status === 400 && thrown) failure = { status, errorClass: thrown };
    } catch (_) {}
    throw error;
  } finally {
    try {
      // Batch subrequests have no route and run inside the batch transaction.
      const route = failure && e.requestEvent.request.pattern;
      if (route) {
        report(e.app, 'server_request_failed', {
          route,
          collection: e.collection ? e.collection.name : undefined,
          status: failure.status,
          error_class: failure.errorClass,
        });
      }
    } catch (_) {}
  }
}

module.exports = { errorClass, observeRequest, report };
