import { expect, it } from 'vitest';

import { gitleaksRetryDelay } from '../run-publication-validation.mjs';

it.each([
  [503, 1, 1000],
  ['ECONNRESET', 2, 2000],
  ['TimeoutError', 3, 4000],
  [503, 4, null],
  [404, 1, null],
  ['CERT_HAS_EXPIRED', 1, null],
])('decides when to retry Gitleaks after %s on attempt %i', (failure, attempt, delay) => {
  expect(gitleaksRetryDelay(failure, attempt)).toBe(delay);
});
