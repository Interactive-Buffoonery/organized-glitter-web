import { it, expect, vi } from 'vitest';
import { DASHBOARD_QUICK_VIEWS, getDashboardQuickViewPatch } from '../quickViews';

it('uses the year when Finished this year is selected', () => {
  const view = DASHBOARD_QUICK_VIEWS.find(item => item.id === 'finished-this-year')!;
  // Cross New Year without reloading the quick views.
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2031, 0, 1));
    expect(getDashboardQuickViewPatch(view).selectedYearFinished).toBe('2031');
  } finally {
    vi.useRealTimers();
  }
});
