import { describe, expect, it } from 'vitest';
import { groupItemsByMonth } from '../groupItemsByMonth';

describe('groupItemsByMonth', () => {
  it('keeps months in distinct groups across a year boundary', () => {
    const groups = groupItemsByMonth([{ date: '2026-01-04' }, { date: '2025-12-30' }]);

    expect(groups.map(group => group.key)).toEqual(['2026-01', '2025-12']);
    expect(groups.map(group => group.label)).toEqual(['January 2026', 'December 2025']);
  });

  it('does not drift a first-of-month date-only string into the prior month', () => {
    const groups = groupItemsByMonth([{ date: '2026-06-01' }]);

    expect(groups[0].key).toBe('2026-06');
  });
});
