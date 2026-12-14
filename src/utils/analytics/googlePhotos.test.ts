import { expect, it } from 'vitest';
import { withoutFileToken } from '@/utils/error/resourceErrorTracking';
import { sanitizeAnalyticsPath } from './sanitizePath';

it('omits Google Photos session IDs from replay network paths', () => {
  expect(sanitizeAnalyticsPath('/v1/sessions/private-session')).toBe('/v1/sessions/[redacted]');
});

it('omits Google Photos session IDs from failed request diagnostics', () => {
  expect(withoutFileToken('https://photospicker.googleapis.com/v1/sessions/private-session')).toBe(
    'https://photospicker.googleapis.com/v1/sessions/[redacted]'
  );
});
