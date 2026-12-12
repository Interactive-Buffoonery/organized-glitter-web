import { describe, expect, it, vi } from 'vitest';
import { UsersService } from '../users.service';

const records = vi.hoisted(() => ({ getOne: vi.fn(), subscribe: vi.fn() }));

// Supply incomplete records and realtime events at the PocketBase boundary.
vi.mock('@/lib/pocketbase', () => ({ pb: { collection: () => records } }));
// Keep the existing signed-in owner for the preference subscription.
vi.mock('@/services/auth', () => ({
  isAuthenticated: () => true,
  getCurrentUserId: () => 'u1',
}));

describe('UsersService analytics preference', () => {
  it('fails closed when the backend omits the preference', async () => {
    records.getOne.mockResolvedValue({ id: 'u1' });

    await expect(UsersService.getAnalyticsOptOut('u1')).rejects.toMatchObject({ type: 'server' });
  });

  it('subscribes only to this account and fails closed on missing data or deletion', async () => {
    const unsubscribe = vi.fn().mockResolvedValue(undefined);
    const callback = vi.fn();
    records.subscribe.mockResolvedValue(unsubscribe);

    const stop = await UsersService.subscribeAnalyticsPreference('u1', callback);
    const onEvent = records.subscribe.mock.calls[0][1];
    expect(records.subscribe).toHaveBeenCalledWith('u1', onEvent, { fields: 'analytics_opt_out' });
    expect(stop).toBe(unsubscribe);

    onEvent({ action: 'update', record: { analytics_opt_out: true } });
    onEvent({ action: 'update', record: { analytics_opt_out: false } });
    onEvent({ action: 'update', record: {} });
    onEvent({ action: 'delete', record: { analytics_opt_out: false } });
    expect(callback.mock.calls).toStrictEqual([[true], [false], [true], [true]]);
  });
});
