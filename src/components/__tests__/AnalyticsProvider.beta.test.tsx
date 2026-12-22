import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import posthog from 'posthog-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UsersService } from '@/services/pocketbase/users.service';
import { AnalyticsEvent } from '@/services/analytics-events';
import {
  resumeDeletionAnalytics,
  suspendDeletionAnalytics,
} from '@/services/accountDeletion/analytics';
import {
  captureAccountAnalyticsEvent,
  getAnalyticsEnabled,
  syncAnalyticsConsent,
} from '@/services/analytics-preference';
import { AnalyticsPreference } from '../profile/AnalyticsPreference';

const { auth, authListeners } = vi.hoisted(() => {
  vi.stubEnv('VITE_PUBLIC_POSTHOG_KEY', 'phc_synthetic_analytics_test');
  vi.stubEnv('VITE_PUBLIC_POSTHOG_HOST', 'https://example.test/glimmer');
  vi.stubGlobal('location', { ...window.location, hostname: 'beta.organizedglitter.app' });
  return {
    authListeners: new Set<(token?: string) => void>(),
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
  onAuthChange: (callback: (token?: string) => void) => {
    authListeners.add(callback);
    callback();
    return () => authListeners.delete(callback);
  },
}));
vi.mock('@/services/pocketbase/users.service', () => ({
  UsersService: {
    verifySession: vi.fn(async () => true),
    getAnalyticsOptOut: async () => false,
    updateAnalyticsOptOut: async (_id: string, optOut: boolean) => optOut,
    subscribeAnalyticsPreference: async () => async () => {},
    subscribeRealtimeConnect: async () => async () => {},
  },
}));

import { AnalyticsProvider } from '../AnalyticsProvider';

async function renderProvider(accept = true) {
  render(
    <MemoryRouter>
      <AnalyticsProvider>
        <AnalyticsPreference />
      </AnalyticsProvider>
    </MemoryRouter>
  );
  await act(async () => {
    authListeners.forEach(callback => callback());
    await Promise.resolve();
  });
  if (accept) fireEvent.click(screen.getByRole('button', { name: 'Continue to beta' }));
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
    Reflect.deleteProperty(navigator, 'doNotTrack');
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('keeps a cached account disabled when a newer session fails verification', async () => {
    localStorage.setItem('og:beta:participation:v1', 'replay');
    let resolve!: (valid: boolean) => void;
    const pending = new Promise<boolean>(done => {
      resolve = done;
    });
    const init = vi.spyOn(posthog, 'init');
    vi.mocked(UsersService.verifySession)
      .mockReturnValueOnce(pending)
      .mockRejectedValueOnce(new Error('revoked'));
    const root = document.createElement('div');
    root.id = 'root';
    document.body.append(root);
    try {
      await renderProvider(false);
      expect(getAnalyticsEnabled()).toBe(false);
      expect(root.dataset.appReady).toBeUndefined();
      await act(async () => resolve(true));
      expect(getAnalyticsEnabled()).toBe(false);
      expect(init).not.toHaveBeenCalled();
      await act(async () => authListeners.forEach(callback => callback()));
      expect(getAnalyticsEnabled()).toBe(true);
      expect(posthog.get_distinct_id()).toBe(auth.user.id);
    } finally {
      root.remove();
    }
  });

  it('retries verification on reconnect without repeating page views or losing sign-in', async () => {
    await renderProvider();
    const capture = vi.spyOn(posthog, 'capture');
    const verify = vi.mocked(UsersService.verifySession);
    verify.mockRejectedValueOnce(new Error('offline'));
    await act(async () => authListeners.forEach(callback => callback()));
    expect(getAnalyticsEnabled()).toBe(false);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(getAnalyticsEnabled()).toBe(true);
    await act(async () => {
      authListeners.forEach(callback => callback('new-session'));
      captureAccountAnalyticsEvent(AnalyticsEvent.AUTH_LOGIN_SUCCEEDED, { method: 'password' });
      expect(capture).not.toHaveBeenCalledWith(
        AnalyticsEvent.AUTH_LOGIN_SUCCEEDED,
        expect.anything()
      );
    });
    expect(capture).toHaveBeenCalledWith(AnalyticsEvent.AUTH_LOGIN_SUCCEEDED, {
      method: 'password',
    });
    verify.mockClear();
    await act(async () => authListeners.forEach(callback => callback('new-session')));
    expect(verify).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalledWith(AnalyticsEvent.PAGE_VIEW, expect.anything());
    expect(capture).not.toHaveBeenCalledWith(AnalyticsEvent.SESSION_CONTEXT, expect.anything());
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

  it('stops capture and replay and restores the same account after unsent cancellation', async () => {
    await renderProvider();
    const reset = vi.spyOn(posthog, 'reset');
    const stop = vi.spyOn(posthog, 'stopSessionRecording');
    act(() => suspendDeletionAnalytics());
    expect(stop).toHaveBeenCalledOnce();
    expect(getAnalyticsEnabled()).toBe(false);
    expect(posthog.has_opted_out_capturing()).toBe(true);
    expect(posthog.capture('project_created')).toBeUndefined();
    act(() => {
      resumeDeletionAnalytics();
      syncAnalyticsConsent();
    });
    expect(reset).not.toHaveBeenCalled();
    expect(posthog.get_distinct_id()).toBe('beta-account');
    expect(posthog.config.disable_session_recording).toBe(false);
    expect(posthog.capture('project_created')?.event).toBe('project_created');
  });

  it('removes account tokens from replay navigation and links', async () => {
    await renderProvider();
    const url = 'https://beta.organizedglitter.app/auth/verify-email/private-token?next=secret';
    const recording = posthog.config.session_recording;
    const request = { name: url, entryType: 'navigation', startTime: 0, duration: 0 };
    const safeUrl = 'https://beta.organizedglitter.app/auth/verify-email/[redacted]';
    expect(recording?.maskCapturedNetworkRequestFn?.(request)?.name).toBe(safeUrl);
    expect(recording?.maskAttributeFn?.('href', url)).toBe(safeUrl);
    const snapshot = posthog.capture('$snapshot', {
      $current_url: url,
      $snapshot_data: [{ type: 4, data: { href: url, width: 320, height: 640 } }],
    });
    expect(JSON.stringify(snapshot?.properties)).not.toMatch(/private-token|secret/);
  });

  it('drops file links, file tokens, record IDs and email addresses from click events', async () => {
    await renderProvider();
    const sent = JSON.stringify(posthog.capture('$autocapture', autocaptureProperties));
    expect(sent).toContain('$elements_chain');
    expect(sent).not.toMatch(/synthetic-file-token|private-photo|rec123|private-project|@example/);
  });

  it('waits for Continue and lets testers opt out of replay without losing clicks', async () => {
    await renderProvider(false);
    expect(posthog.capture('$autocapture', autocaptureProperties)).toBeUndefined();
    expect(posthog.sessionRecordingStarted()).toBe(false);
    const replay = () => screen.getByRole('switch', { name: 'Allow session replay' });
    expect(replay()).toBeChecked();
    fireEvent.click(replay());
    fireEvent.click(screen.getByRole('button', { name: 'Continue to beta' }));
    expect(replay()).not.toBeChecked();
    expect(posthog.capture('$snapshot', { $snapshot_data: [] })).toBeUndefined();
    expect(posthog.capture('$autocapture', autocaptureProperties)?.event).toBe('$autocapture');
    fireEvent.click(replay());
    expect(posthog.config.disable_session_recording).toBe(false);
    fireEvent.click(replay());
    expect(posthog.sessionRecording?.isReplayOff).toBe(true);
    expect(posthog.capture('$snapshot', { $snapshot_data: [] })).toBeUndefined();
  });

  it('respects Do Not Track after accepting beta participation', async () => {
    await renderProvider();
    Object.defineProperty(navigator, 'doNotTrack', { configurable: true, value: '1' });
    expect(posthog.sessionRecording?.isReplayOff).toBe(true);
    expect(posthog.capture('$snapshot', { $snapshot_data: [] })).toBeUndefined();
    expect(posthog.capture('$autocapture', autocaptureProperties)).toBeUndefined();
  });
});
