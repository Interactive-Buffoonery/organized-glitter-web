import { expect, it } from 'vitest';
import { settleSwipe } from './homeSwipe';

it.each([
  [30, 0.8, 'manage'],
  [30, 0.1, null],
  [-80, 0, 'log'],
  [-80, 0.9, null],
] as const)('settles a Home swipe at %ipx moving %fpx/ms', (offset, velocity, expected) => {
  expect(settleSwipe(offset, velocity, 180, 120)).toBe(expected);
});
