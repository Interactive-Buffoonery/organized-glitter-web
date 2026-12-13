import { act, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import posthog from 'posthog-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAnalyticsEnabled } from '@/services/analytics-preference';

const { auth, authListeners } = vi.hoisted(() => {
  vi.stubEnv('VITE_PUBLIC_POSTHOG_KEY', 'phc_synthetic_analytics_test');
  vi.stubEnv('VITE_PUBLIC_POSTHOG_HOST', 'https://example.test/glimmer');
  vi.stubGlobal('location', { ...window.location, hostname: 'beta.organizedglitter.app' });
  return {
    authListeners: new Set<() => void>(),
    auth: {
      user: { id: 'beta-account', created: '2026-01-01' },
      isAuthenticated: true,
      initialCheckComplete: true,
    },
  };
});

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));
vi.mock('@/services/auth', () => ({
  getCurrentUser: () => auth.user,
  onAuthChange: (callback: () => void) => {
    authListeners.add(callback);
    callback();
    return () => authListeners.delete(callback);
  },
}));
vi.mock('@/services/pocketbase/users.service', () => ({
  UsersService: {
    getAnalyticsOptOut: async () => false,
    updateAnalyticsOptOut: async (_id: string, optOut: boolean) => optOut,
    subscribeAnalyticsPreference: async () => async () => {},
    subscribeRealtimeConnect: async () => async () => {},
  },
}));

import { AnalyticsProvider } from '../AnalyticsProvider';

async function renderProvider() {
  render(
    <MemoryRouter>
      <AnalyticsProvider>
        <div />
      </AnalyticsProvider>
    </MemoryRouter>
  );
  await act(async () => {
    authListeners.forEach(callback => callback());
    await Promise.resolve();
  });
}

const fileUrl =
  'https://example.test/api/files/pbc_photos/rec123/private-photo.jpg?token=synthetic-file-token';
const autocaptureProperties = {
  $event_type: 'click',
  $current_url: 'https://beta.organizedglitter.app/projects/private-project',
  $elements_chain: `a.photo-link:attr__href="${fileUrl}"href="${fileUrl}"nth-child="1";span:text="person@example.test"`,
  $elements: [{ tag_name: 'a', attr__href: fileUrl, attr__title: 'person@example.test' }],
};

describe('AnalyticsProvider on the beta site', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
  });

  afterEach(async () => {
    await act(async () => {
      await setAnalyticsEnabled(true);
    });
    Reflect.deleteProperty(navigator, 'doNotTrack');
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('turns on replay and click tracking with typed text, file inputs and file tokens hidden', async () => {
    await renderProvider();
    expect(posthog.config).toMatchObject({
      disable_session_recording: false,
      autocapture: expect.objectContaining({ element_attribute_ignorelist: expect.any(Array) }),
      advanced_disable_flags: false,
      mask_all_text: true,
      enable_recording_console_log: false,
    });
    expect(posthog.config.session_recording).toMatchObject({
      maskAllInputs: true,
      maskTextSelector: '[contenteditable]',
      blockSelector: 'input[type="file"]',
      recordHeaders: false,
      recordBody: false,
    });
    expect(posthog.config.session_recording?.maskAttributeFn?.('src', fileUrl)).not.toContain(
      'synthetic-file-token'
    );
    expect(posthog.sessionRecording?.isReplayOff).toBe(false);
    const dropLog = posthog.config.logs?.beforeSend;
    expect(typeof dropLog === 'function' && dropLog({} as never)).toBeNull();
    const snapshot = posthog.capture('$snapshot', { $snapshot_data: [{ data: '/projects/a' }] });
    expect(snapshot?.properties.$snapshot_data).toEqual([{ data: '/projects/a' }]);
  });

  it('removes account tokens from replay navigation and links', async () => {
    await renderProvider();
    const url = 'https://beta.organizedglitter.app/auth/verify-email/private-token?next=secret';
    const recording = posthog.config.session_recording;
    const request = { name: url, entryType: 'navigation', startTime: 0, duration: 0 };
    const safeUrl = 'https://beta.organizedglitter.app/auth/verify-email/[redacted]';
    expect(recording?.maskCapturedNetworkRequestFn?.(request)?.name).toBe(safeUrl);
    expect(recording?.maskAttributeFn?.('href', url)).toBe(safeUrl);
  });

  it('drops file links, file tokens, record IDs and email addresses from click events', async () => {
    await renderProvider();
    const sent = JSON.stringify(posthog.capture('$autocapture', autocaptureProperties));
    expect(sent).toContain('$elements_chain');
    expect(sent).not.toMatch(/synthetic-file-token|private-photo|rec123|private-project|@example/);
  });

  it('keeps replay and click tracking off when analytics is off or Do Not Track is on', async () => {
    await renderProvider();
    const stopRecording = vi.spyOn(posthog.sessionRecording!, 'stopRecording');
    await act(async () => {
      await setAnalyticsEnabled(false);
    });
    expect(stopRecording).toHaveBeenCalled();
    expect(posthog.sessionRecording?.isReplayOff).toBe(true);
    expect(posthog.capture('$snapshot', { $snapshot_data: [] })).toBeUndefined();
    expect(posthog.capture('$autocapture', autocaptureProperties)).toBeUndefined();

    await act(async () => {
      await setAnalyticsEnabled(true);
    });
    Object.defineProperty(navigator, 'doNotTrack', { configurable: true, value: '1' });
    expect(posthog.sessionRecording?.isReplayOff).toBe(true);
    expect(posthog.capture('$snapshot', { $snapshot_data: [] })).toBeUndefined();
    expect(posthog.capture('$autocapture', autocaptureProperties)).toBeUndefined();
  });
});
