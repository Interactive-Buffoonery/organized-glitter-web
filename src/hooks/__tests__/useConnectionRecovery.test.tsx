import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OfflinePage } from '@/components/OfflinePage';
import { useConnectionRecovery } from '@/hooks/useConnectionRecovery';

const ConnectionScreen = () => {
  const { state, checkConnection } = useConnectionRecovery();

  return state.status === 'online' ? null : (
    <OfflinePage
      onCheckConnection={checkConnection}
      isChecking={state.status === 'checking'}
      error={state.status === 'failed' ? state.message : null}
    />
  );
};

// The health request is the network boundary; everything above it is real.
const health = vi.fn<typeof fetch>();
const fail = () => Promise.reject(new TypeError('Failed to fetch'));
const succeed = () => Promise.resolve(new Response('{}'));
const hang = () => new Promise<Response>(() => undefined);

let startedAt = 0;
let requestSeconds: number[] = [];
let respond = fail as () => Promise<Response>;

const advance = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1_000));

const setConnection = (event: 'online' | 'offline') => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(event === 'online');
  return act(async () => {
    window.dispatchEvent(new Event(event));
  });
};

const setTabHidden = (hidden: boolean) => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
  return act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

const checkButton = () => screen.getByRole('button', { name: 'Check connection' });
const press = () => act(async () => void fireEvent.click(checkButton()));

/** Shows the offline screen and starts the request clock. */
const goOffline = async () => {
  const view = render(<ConnectionScreen />, { wrapper: StrictMode });
  await setConnection('offline');
  await advance(1);
  startedAt = Date.now();
  return view;
};

describe('useConnectionRecovery', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', health);
    // Without jitter, every delay is its full length.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    requestSeconds = [];
    respond = fail;
    health.mockReset().mockImplementation(() => {
      requestSeconds.push((Date.now() - startedAt) / 1_000);
      return respond();
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('rechecks with growing delays until a check succeeds, then stops', async () => {
    await goOffline();
    await setConnection('online');
    await advance(194);
    respond = succeed;
    await advance(1);

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await advance(300);
    await setTabHidden(false);
    expect(requestSeconds).toStrictEqual([0, 5, 15, 35, 75, 135, 195]);
  });

  it('leaves the screen and focus alone during an automatic recheck', async () => {
    await goOffline();
    await setConnection('online');
    await advance(1);
    const error = screen.getByRole('status');
    respond = hang;
    await advance(5);

    expect(requestSeconds).toStrictEqual([0, 5]);
    expect(checkButton()).toBeEnabled();
    expect(checkButton()).toHaveFocus();
    // The same element, so screen readers do not announce the error again.
    expect(screen.getByRole('status')).toBe(error);
  });

  it('replaces a recheck in flight and restarts the delays on a button press', async () => {
    await goOffline();
    await setConnection('online');
    await advance(14);
    respond = hang;
    await advance(2);
    await press();

    expect(screen.getByRole('button', { name: 'Checking…' })).toBeDisabled();
    expect(health.mock.calls[2][1]?.signal?.aborted).toBe(true);

    respond = fail;
    // The pressed check times out at 21 seconds and the next follows 5 later.
    await advance(12);
    expect(requestSeconds).toStrictEqual([0, 5, 15, 16, 26]);
  });

  it('recovers after a manual check times out while the browser reports offline', async () => {
    await goOffline();
    respond = hang;
    await press();
    await advance(5);
    expect(screen.getByRole('status')).toBeInTheDocument();
    respond = succeed;
    await advance(5);

    expect(requestSeconds).toStrictEqual([0, 10]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it.each([
    ['going offline', 'a waiting recheck', 1, () => setConnection('offline')],
    ['going offline', 'a recheck in flight', 6, () => setConnection('offline')],
    ['unmounting', 'a waiting recheck', 1, (unmount: () => void) => unmount()],
    ['unmounting', 'a recheck in flight', 6, (unmount: () => void) => unmount()],
  ])('%s cancels %s', async (_event, _recheck, seconds, stop) => {
    const { unmount } = await goOffline();
    await setConnection('online');
    respond = hang;
    await advance(seconds);
    const sent = [...requestSeconds];
    await stop(unmount);
    await advance(300);

    expect(requestSeconds).toStrictEqual(sent);
    expect(health.mock.lastCall?.[1]?.signal?.aborted).toBe(seconds === 6);
  });

  it('waits while the tab is hidden and rechecks when it is visible again', async () => {
    await goOffline();
    await setConnection('online');
    await setTabHidden(true);
    await advance(100);
    expect(requestSeconds).toStrictEqual([0]);

    respond = succeed;
    await setTabHidden(false);
    expect(requestSeconds).toStrictEqual([0, 100]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
