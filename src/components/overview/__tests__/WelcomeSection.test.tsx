import { act, it, expect, renderWithProviders, screen, vi } from '@/test-utils';
import { WelcomeSection } from '../WelcomeSection';

it('refreshes the welcome date when returning after midnight', () => {
  // Simulate a background tab spanning midnight.
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
    renderWithProviders(
      <WelcomeSection
        displayName="Alex"
        verticals={{ diamond_painting: true, coloring_books: true, isLoading: false }}
      />
    );
    vi.setSystemTime(new Date(2027, 0, 1));
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(screen.getByText('Friday, January 1')).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});
