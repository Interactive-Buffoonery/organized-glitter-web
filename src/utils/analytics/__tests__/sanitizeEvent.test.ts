import { describe, expect, it } from 'vitest';
import type { CaptureResult } from 'posthog-js';
import { isAllowedAnalyticsEvent, sanitizeAnalyticsEvent } from '../sanitizeEvent';
import { sanitizeAnalyticsPath } from '../sanitizePath';

describe('sanitizeAnalyticsEvent', () => {
  it('removes record IDs from SDK URLs, paths and person properties', () => {
    const path = '/coloring/private-book/pages/private-page';
    const url = `https://example.test${path}?q=private-search`;
    const event: CaptureResult = {
      uuid: 'event-id',
      event: '$pageview',
      properties: {
        path,
        $current_url: url,
        $session_entry_url: url,
        $referrer: 'https://example.test/projects/private-project/edit',
        $set_once: { $initial_pathname: path },
      },
      $set: { $initial_current_url: url },
    };

    const result = sanitizeAnalyticsEvent(event);
    expect(result.properties.path).toBe('/coloring/:bookId/pages/:pageId');
    expect(result.properties.$referrer).toBe('https://example.test/projects/:id/edit');
    expect(JSON.stringify(result)).not.toMatch(/private-(book|page|project|search)/);
  });

  it('removes record IDs from the coloring page colors path', () => {
    expect(sanitizeAnalyticsPath('/coloring/private-book/pages/private-page/colors')).toBe(
      '/coloring/:bookId/pages/:pageId/colors'
    );
  });

  it.each(['confirm-password-reset', 'verify-email', 'confirm-email-change'])(
    'removes bearer tokens from the complete %s payload',
    route => {
      const token = 'synthetic-auth-token-123';
      const path = `/auth/${route}/${token}`;
      const url = `https://example.test${path}?token=${token}#${token}`;
      const event: CaptureResult = {
        uuid: 'event-id',
        event: '$pageview',
        properties: {
          $pathname: path,
          $current_url: url,
          $session_entry_url: url,
          $session_entry_pathname: `${path}/`,
          $referrer: url,
          $set: { $initial_current_url: url },
          $set_once: { $initial_pathname: path },
        },
        $set: { $initial_current_url: url },
        $set_once: { nested: [{ $initial_pathname: path }] },
      };

      const result = sanitizeAnalyticsEvent(event);
      expect(JSON.stringify(result)).not.toContain(token);
      expect(result.properties.$pathname).toBe(`/auth/${route}/[redacted]`);
      expect(result.properties.$current_url).toBe(`https://example.test/auth/${route}/[redacted]`);
      expect(event.properties.$pathname).toBe(path);
    }
  );

  it.each([
    [
      'api_request_failed',
      { status: 400, method: 'POST', route_label: '/api/', has_field_errors: false },
    ],
    ['mutation_failed', { mutation_label: 'tag_update', error_type: 'Error' }],
    [
      'mutation_failed',
      {
        mutation_label: 'coloring_page_update',
        error_type: 'ClientResponseError',
        status: 409,
        operation: 'undo_status',
        reason: 'stale_undo',
        surface: 'coloring_book_detail',
      },
    ],
    ['import_started', { surface: 'settings_data', source: 'dac_csv' }],
    ['photo_preparation_failed', { surface: 'swatch', partial: true }],
    [
      'mutation_succeeded',
      { mutation_label: 'color_reference_save', operation: 'photos', reference_kind: 'strip' },
    ],
  ])('keeps only the allowed %s properties', (name, allowed) => {
    const event: CaptureResult = {
      uuid: 'event-id',
      event: name,
      properties: {
        reason: 'private error text',
        ...allowed,
        token: 'project-token',
        distinct_id: 'anon-id',
        $lib: 'web',
        $session_entry_utm_content: 'private-record-id',
        message: 'user text',
        url: 'https://example.test/api/collections/projects/records/private-id',
      },
    };

    expect(sanitizeAnalyticsEvent(event).properties).toEqual({
      ...allowed,
      token: 'project-token',
      distinct_id: 'anon-id',
      $lib: 'web',
    });
    expect(isAllowedAnalyticsEvent(name)).toBe(true);
  });

  it('drops campaign values PostHog copies into session entry properties', () => {
    const event: CaptureResult = {
      uuid: 'event-id',
      event: '$pageview',
      properties: {
        $session_entry_utm_content: 'private-record-id',
        $set_once: { $initial_utm_content: 'private-record-id' },
      },
    };

    expect(JSON.stringify(sanitizeAnalyticsEvent(event))).not.toContain('private-record-id');
  });
});
