import { expect, it } from 'vitest';
import { settleSwipe, swipeSpring } from './homeSwipe';

it.each([
  [120, 1, false],
  [-30, -0.8, true],
  [-75, 0, false],
  [-78, 0, true],
  [-80, 0.9, false],
] as const)('settles a Home swipe at %ipx moving %fpx/ms', (offset, velocity, expected) => {
  expect(settleSwipe(offset, velocity, 180)).toBe(expected);
});

it('dismisses with a short pull or a swipe past the closed position', () => {
  expect(settleSwipe(-160, 0, 180, true)).toBe(false);
  expect(settleSwipe(36, 1.5, 180, true)).toBe(false);
});

it('keeps opening when a second swipe catches the panel mid-animation', () => {
  expect(settleSwipe(-135, 0, 180, true, -95)).toBe(true);
});

it('keeps the panel open when the user flicks back toward it', () => {
  expect(settleSwipe(-150, -1, 180, true)).toBe(true);
});

it('drops momentum that would push the row away from its target', () => {
  expect(swipeSpring(-36, 1.5)).toBe(swipeSpring(-36, 0));
});
