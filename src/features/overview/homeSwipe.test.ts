import { expect, it } from 'vitest';
import { settleSwipe, swipeSpring } from './homeSwipe';

it.each([
  [30, 0.8, 'manage'],
  [78, 0, 'manage'],
  [-52, 0, 'log'],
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

it('closes an open panel after dragging back 42% of its width', () => {
  expect(settleSwipe(-69, 0, 180, 120, 'log')).toBeNull();
  expect(settleSwipe(104, 0, 180, 120, 'manage')).toBeNull();
});

it.each([
  ['log', -100, 0],
  ['manage', 160, 0],
  ['log', 36, 1.5],
  ['manage', -60, -0.2],
] as const)('dismisses %s after a reverse swipe ending at %ipx', (side, offset, velocity) => {
  expect(settleSwipe(offset, velocity, 180, 120, side)).toBeNull();
});

it('keeps opening when a second swipe catches the panel mid-animation', () => {
  expect(settleSwipe(135, 0, 180, 120, 'manage', 95)).toBe('manage');
});

it('keeps the panel open when the user flicks back toward it', () => {
  expect(settleSwipe(150, 1, 180, 120, 'manage', 180)).toBe('manage');
});

it('drops momentum that would push a dismissal farther into the opposite actions', () => {
  expect(swipeSpring(-36, 1.5)).toBe(swipeSpring(-36, 0));
});
