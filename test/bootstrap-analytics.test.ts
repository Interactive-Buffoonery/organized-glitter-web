import { expect, it, vi } from 'vitest';
import '../public/js/bootstrap-analytics.js';

type Capture = (reason: string, options: Record<string, unknown>) => boolean;
const { captureBootstrapFailureShown, captureBootstrapRecovery } = (
  window as Window & { __OG_BOOTSTRAP_ANALYTICS__: Record<string, Capture> }
).__OG_BOOTSTRAP_ANALYTICS__;

it('suppresses both startup beacons while the supplied storage has a deletion marker', () => {
  // Use separate storage from the global default and intercept the browser beacon.
  const storage = sessionStorage;
  const sendBeacon = vi.fn(() => true);
  const options = { storage, sendBeacon, config: { key: 'phc_test', host: '/glimmer' } };
  const marker = 'og:account-deletion:analytics-fence:v1:backend:account-a:attempt';
  storage.setItem('unrelated', 'value');
  storage.setItem(marker, '1');
  try {
    expect(captureBootstrapFailureShown('startup_timeout', options)).toBe(false);
    expect(captureBootstrapRecovery('startup_timeout', options)).toBe(false);
    expect(sendBeacon).not.toHaveBeenCalled();
    storage.removeItem(marker);
    expect(captureBootstrapFailureShown('startup_timeout', options)).toBe(true);
    expect(sendBeacon).toHaveBeenCalledOnce();
  } finally {
    storage.clear();
  }
});
