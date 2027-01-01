import { expect, it } from 'vitest';
import { adjustBreaks, elapsed, pause, resume, startTimer } from './timer';

it('deducts only new break time when a correction overlaps a pause or another break', () => {
  const start = Date.UTC(2027, 0, 1, 23, 45);
  const at = (minutes: number) => start + minutes * 60_000;
  const paused = pause(startTimer(start), at(21));
  const stopped = pause(resume(paused, at(26)), at(33));
  expect(elapsed(paused, at(26))).toBe(21 * 60_000);
  expect(elapsed(stopped, at(90))).toBe(28 * 60_000);
  const missed = adjustBreaks(stopped, [[at(18), at(33)]], 28);
  expect(missed).toBe(18);
  const corrected = { ...stopped, breaks: [[at(18), at(33)]] as [number, number][] };
  expect(adjustBreaks(corrected, [...corrected.breaks, [at(16), at(24)]], 18)).toBe(16);
  expect(adjustBreaks(corrected, [], 13)).toBe(23);
});

it('rejects a duplicate, an out-of-session break and a break that erases the session', () => {
  const timer = pause(resume(pause(startTimer(0), 60_000), 120_000), 180_000);
  expect(adjustBreaks(timer, [[60_000, 120_000]], 2)).toBe('That time is already on break.');
  expect(adjustBreaks(timer, [[0, 240_000]], 2)).toBe(
    'The break must start and end during this session.'
  );
  expect(adjustBreaks(timer, [[0, 180_000]], 2)).toBe('Leave at least a minute of painting time.');
});
