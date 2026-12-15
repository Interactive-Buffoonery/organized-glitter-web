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

it.each([
  [-40, 2],
  [40, -2],
])(
  'closes instead of switching sides when a flick projects past zero from %ipx',
  (offset, velocity) => {
    expect(settleSwipe(offset, velocity, 200, 130)).toBeNull();
  }
);
