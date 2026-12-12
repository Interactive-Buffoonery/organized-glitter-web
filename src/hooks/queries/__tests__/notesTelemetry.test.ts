import { QueryClient } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { observeNotesLoads } from '../notesTelemetry';

const state = vi.hoisted(() => ({ capture: vi.fn(), enabled: true, epoch: 1 }));
vi.mock('@/services/analytics-escape-hatch', () => ({ capture: state.capture }));
vi.mock('@/services/analytics-preference', () => ({ getAnalyticsEnabled: () => state.enabled }));
vi.mock('@/services/auth/sessionIdentity', () => ({
  captureSessionIdentity: () => ({ epoch: state.epoch }),
  isCurrentSessionIdentity: ({ epoch }: { epoch: number }) => epoch === state.epoch,
}));

it('reports settled Notes loads once and drops private data, opted-out and stale results', async () => {
  const client = new QueryClient();
  const stop = observeNotesLoads(client);
  const load = (surface: string, queryFn: () => Promise<string>) =>
    client.fetchQuery({
      queryKey: ['notesFeed', 'private-project', surface],
      meta: { notesSurface: surface },
      retry: 1,
      retryDelay: 0,
      queryFn,
    });
  try {
    const fail = vi.fn(async () => {
      throw new Error('private note');
    });
    await expect(load('archive', fail)).rejects.toThrow('private note');
    expect(fail).toHaveBeenCalledTimes(2);
    await load('archive', async () => 'private text');
    await load('history', async () => {
      state.epoch++;
      return 'another account';
    });
    state.enabled = false;
    await load('feed', async () => 'private photo');
    expect(state.capture.mock.calls).toEqual([
      ['notes_load_result', { surface: 'archive', outcome: 'failed' }],
      ['notes_load_result', { surface: 'archive', outcome: 'loaded' }],
    ]);
  } finally {
    stop();
    client.clear();
  }
});
