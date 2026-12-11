/// <reference path="../pb_data/types.d.ts" />

// Server failure signals for PostHog. Callers pass fixed labels only: never
// user or record IDs, emails, record data, URLs or error messages. Reporting
// never throws and does nothing until POSTHOG_PROJECT_KEY is configured.
const ENVIRONMENTS = ['production', 'preview', 'local', 'other'];

function errorClass(error) {
  try {
    const match = /^([A-Z][A-Za-z]{0,40}Error)(?::|$)/.exec(String(error));
    return match ? match[1] : 'Error';
  } catch (_) {
    return 'Error';
  }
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

module.exports = { errorClass, report };
