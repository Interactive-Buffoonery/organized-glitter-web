import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { vi } from 'vitest';

export const configured = {
  POSTHOG_PROJECT_KEY: 'phc_public_test_key',
  POSTHOG_ENVIRONMENT: 'production',
};

export function loadReporter({ settings = configured, send } = {}) {
  const module = { exports: {} };
  const http = { send: send ?? vi.fn(() => ({ statusCode: 200 })) };
  const hookSettings = { get: vi.fn((_app, name) => settings[name] ?? '') };
  vm.runInNewContext(readFileSync('pb_hooks/posthog_reporter.js', 'utf8'), {
    module,
    __hooks: '/hooks',
    $http: http,
    require: path => {
      if (path === '/hooks/hook_settings.js') return hookSettings;
      throw new Error(`Unexpected require: ${path}`);
    },
  });
  return { reporter: module.exports, send: http.send, hookSettings };
}

export const sentPayloads = send => send.mock.calls.map(([request]) => JSON.parse(request.body));
