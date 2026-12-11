import { describe, expect, it, vi } from 'vitest';

import { configured, loadReporter, sentPayloads } from './posthogReporter.js';

const app = {};

describe('PocketBase PostHog reporter', () => {
  it('posts an anonymous server event to the capture endpoint', () => {
    const { reporter, send } = loadReporter();

    expect(
      reporter.report(app, 'server_cron_failed', { job: 'nightly', error_class: 'Error' })
    ).toBe(true);

    expect(send).toHaveBeenCalledOnce();
    const [request] = send.mock.calls[0];
    expect(request).toMatchObject({
      method: 'POST',
      url: 'https://us.i.posthog.com/i/v0/e/',
      headers: { 'Content-Type': 'application/json' },
      timeout: 3,
    });
    expect(JSON.parse(request.body)).toEqual({
      api_key: 'phc_public_test_key',
      event: 'server_cron_failed',
      distinct_id: 'server',
      properties: {
        job: 'nightly',
        error_class: 'Error',
        environment: 'production',
        $process_person_profile: false,
        $geoip_disable: true,
      },
    });
  });

  it('uses the configured host and limits environment to known values', () => {
    const { reporter, send } = loadReporter({
      settings: {
        ...configured,
        POSTHOG_HOST: 'https://eu.i.posthog.com',
        POSTHOG_ENVIRONMENT: 'staging-sarah',
      },
    });

    reporter.report(app, 'server_cron_failed', {});

    expect(send.mock.calls[0][0].url).toBe('https://eu.i.posthog.com/i/v0/e/');
    expect(sentPayloads(send)[0].properties.environment).toBe('other');
  });

  it.each([
    ['a missing project key', { POSTHOG_ENVIRONMENT: 'production' }],
    ['a host with a path', { ...configured, POSTHOG_HOST: 'https://us.i.posthog.com/capture' }],
    ['a host without a scheme', { ...configured, POSTHOG_HOST: 'us.i.posthog.com' }],
  ])('does nothing with %s', (_label, settings) => {
    const { reporter, send } = loadReporter({ settings });

    expect(reporter.report(app, 'server_cron_failed', {})).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it('swallows timeouts and transport errors', () => {
    const send = vi.fn(() => {
      throw new Error('context deadline exceeded');
    });
    const { reporter } = loadReporter({ send });

    expect(reporter.report(app, 'server_cron_failed', {})).toBe(false);
    expect(send).toHaveBeenCalledOnce();
  });

  it('swallows non-2xx responses', () => {
    const { reporter } = loadReporter({ send: vi.fn(() => ({ statusCode: 503 })) });

    expect(reporter.report(app, 'server_cron_failed', {})).toBe(false);
  });

  it('swallows unreadable hook settings', () => {
    const { reporter, hookSettings, send } = loadReporter();
    hookSettings.get.mockImplementation(() => {
      throw new Error('settings unavailable');
    });

    expect(reporter.report(app, 'server_cron_failed', {})).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('errorClass', () => {
  const { reporter } = loadReporter();

  it.each([
    ['a JS exception', new TypeError('Cannot read property of user@example.test'), 'TypeError'],
    ['a PocketBase GoError', { toString: () => 'GoError: Failed to create record.' }, 'GoError'],
    ['an exception string', 'ReferenceError: secret is not defined', 'ReferenceError'],
    ['a Go error string', 'sql: no rows in result set', 'Error'],
    ['a class name mid-message', 'Note: TypeError in the middle', 'Error'],
    ['a rule denial', 'create rule failure: sql: no rows in result set', 'Error'],
    ['an unknown class-like prefix', 'SecretTokenError: abc', 'Error'],
    ['a worker outcome object', { reason: 'transport' }, 'Error'],
    ['null', null, 'Error'],
    [
      'a throwing toString',
      {
        toString() {
          throw new Error('hostile');
        },
      },
      'Error',
    ],
  ])('keeps only the class name of %s', (_label, error, expected) => {
    expect(reporter.errorClass(error)).toBe(expected);
  });
});
