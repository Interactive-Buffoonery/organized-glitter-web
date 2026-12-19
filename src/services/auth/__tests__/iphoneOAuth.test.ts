import { expect, it } from 'vitest';
import { callbackCode } from '../iphoneOAuth';

const redirect = 'https://data.organizedglitter.app/api/oauth2-redirect';
const discord = redirect + '?state=current&iss=https://discord.com';

it('accepts only the Discord code for the active sign-in', () => {
  expect(callbackCode(discord + '&code=first', 'current', 'discord')).toBe('first');
  expect(() => callbackCode(discord + '&code=first', 'previous', 'discord')).toThrow();
  expect(() => callbackCode(discord + '&code=first&code=second', 'current', 'discord')).toThrow();
  expect(() =>
    callbackCode(discord + '&error=access_denied&code=first', 'current', 'discord')
  ).toThrow(/cancelled/);
  expect(() =>
    callbackCode(
      redirect + '?state=current&iss=https://example.org&code=first',
      'current',
      'discord'
    )
  ).toThrow();
});

it('accepts a Google code only on the registered callback', () => {
  const callback = redirect + '?state=current&code=second';
  expect(callbackCode(callback, 'current', 'google')).toBe('second');
  expect(() => callbackCode(callback.replace('data.', 'other.'), 'current', 'google')).toThrow();
});
