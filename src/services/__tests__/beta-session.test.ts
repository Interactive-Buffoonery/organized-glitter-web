// @vitest-environment-options {"url":"https://beta.organizedglitter.app/login"}
import { expect, it } from 'vitest';
import { pb } from '@/lib/pocketbase';
import { clearTestSession, signInForTest } from '../auth/__tests__/testSession';
import { captureSessionIdentity, isCurrentSessionIdentity } from '../auth/sessionIdentity';
import {
  getAnalyticsEnabled,
  initializeAnalyticsPreference,
  setBetaChoice,
} from '../analytics-preference';

it('starts beta verification only for the committed sign-in', async () => {
  const stop = initializeAnalyticsPreference();
  const beforeSend = pb.beforeSend!;
  const sessions: ReturnType<typeof captureSessionIdentity>[] = [];
  pb.beforeSend = (url, options) => {
    sessions.push(captureSessionIdentity());
    return beforeSend(url, options);
  };
  try {
    setBetaChoice('activity');
    signInForTest('first');
    clearTestSession();
    signInForTest('second');
    expect(getAnalyticsEnabled()).toBe(false);
    await Promise.resolve();
    expect(sessions.map(session => session.accountId)).toStrictEqual(['second']);
    expect(isCurrentSessionIdentity(sessions[0])).toBe(true);
  } finally {
    pb.beforeSend = beforeSend;
    clearTestSession();
    setBetaChoice(null);
    stop();
  }
});
