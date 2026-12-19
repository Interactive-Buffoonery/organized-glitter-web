import { expect, it, vi } from 'vitest';
import { withSignInTimeout } from '../signInTimeout';

it('stops waiting for the sheet and ignores a late callback', async () => {
  // Advance the sign-in deadline without waiting for the user interaction window.
  vi.useFakeTimers();
  try {
    const sheet = Promise.withResolvers<string>();
    const result = withSignInTimeout(() => sheet.promise, 300_000, 'Sign-in timed out');
    await vi.advanceTimersByTimeAsync(299_999);
    const rejected = expect(result).rejects.toThrow('Sign-in timed out');
    await vi.advanceTimersByTimeAsync(1);
    sheet.resolve('late callback');
    await rejected;
  } finally {
    vi.useRealTimers();
  }
});
