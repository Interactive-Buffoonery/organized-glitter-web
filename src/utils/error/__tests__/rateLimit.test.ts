import { expect, it, vi } from 'vitest';
import { queuedPbRequest } from '../rateLimit';

it('returns the last 429 after only two backoffs', async () => {
  // Advance the retry clock without sleeping through randomized delays.
  vi.useFakeTimers();
  try {
    let attempts = 0;
    const start = Date.now();
    const failure = await Promise.all([
      queuedPbRequest(async () => {
        throw { status: 429, attempt: ++attempts };
      }).catch(error => error),
      vi.runAllTimersAsync(),
    ]);
    expect(failure[0]).toStrictEqual({ status: 429, attempt: 3 });
    expect(Date.now() - start).toBeLessThan(8000);
  } finally {
    vi.useRealTimers();
  }
});
