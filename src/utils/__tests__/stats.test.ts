import { describe, expect, it } from 'vitest';
import { formatFinishDuration } from '@/utils/stats';

describe('formatFinishDuration', () => {
  it.each([
    { startedOn: '2026-10-22', completedOn: '2026-10-22', expected: 'Same day' },
    { startedOn: '2026-10-21', completedOn: '2026-10-22', expected: '1 day' },
    { startedOn: '2026-02-20', completedOn: '2026-03-22', expected: '30 days' },
    { startedOn: null, completedOn: '2026-10-22', expected: null },
    { startedOn: '2026-10-23', completedOn: '2026-10-22', expected: null },
  ])('turns $startedOn to $completedOn into $expected', ({ startedOn, completedOn, expected }) => {
    expect(formatFinishDuration(startedOn, completedOn)).toBe(expected);
  });
});
