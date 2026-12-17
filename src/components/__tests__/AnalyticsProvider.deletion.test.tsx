import posthog from 'posthog-js';
import { afterEach, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/contexts/AuthContext';
import { act, renderWithProviders } from '@/test-utils';
import {
  resumeDeletionAnalytics,
  suspendDeletionAnalytics,
} from '@/services/accountDeletion/analytics';
import { syncAnalyticsConsent } from '@/services/analytics-preference';

afterEach(() => {
  resumeDeletionAnalytics();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

it('defers SDK initialization until recovery resolves and starts capture once', async () => {
  vi.stubEnv('VITE_PUBLIC_POSTHOG_KEY', 'phc_test_recovery');
  vi.stubEnv('VITE_PUBLIC_POSTHOG_HOST', 'https://example.test/glimmer');
  // Keep SDK requests and batch timers inside this test.
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
  const init = vi.spyOn(posthog, 'init');
  suspendDeletionAnalytics();
  const { AnalyticsProvider } = await import('../AnalyticsProvider');
  renderWithProviders(
    <AuthProvider>
      <AnalyticsProvider>Recovery</AnalyticsProvider>
    </AuthProvider>
  );
  expect(init).not.toHaveBeenCalled();
  const key = 'og:account-deletion:analytics-fence:v1:backend:account-a:newer';
  localStorage.setItem(key, '1');
  act(() => {
    resumeDeletionAnalytics();
    syncAnalyticsConsent();
  });
  expect(init).not.toHaveBeenCalled();
  localStorage.removeItem(key);
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key, oldValue: '1' }));
  });
  expect(init).toHaveBeenCalledOnce();
  act(() => syncAnalyticsConsent());
  expect(init).toHaveBeenCalledOnce();
  expect(posthog.config.request_batching).toBe(true);
  expect(posthog.capture('session_context')?.event).toBe('session_context');
});
