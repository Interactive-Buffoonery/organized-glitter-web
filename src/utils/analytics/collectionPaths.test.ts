import { expect, it } from 'vitest';
import { sanitizeAnalyticsPath } from './sanitizePath';

it.each([
  ['/collections/k4zqb7v0ncbx0kc/?from=2027-04-01', '/collections/:id'],
  [
    '/api/collections/craft_collection_pages/records/secret',
    '/api/collections/craft_collection_pages/records/:id',
  ],
])('removes private identifiers from %s', (path, expected) => {
  expect(sanitizeAnalyticsPath(path)).toBe(expected);
});
