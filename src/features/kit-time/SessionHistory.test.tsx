import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';
import { AuthProvider } from '@/contexts/AuthContext';
import { expect, it, renderWithProviders, screen } from '@/test-utils';
import { TimerReadout } from './SessionHistory';
import { pause, resume, startTimer, type Timer } from './timer';

it('keeps the recorded minute visible on resume before the next clock tick', () => {
  // Resume before the interval can refresh the readout.
  vi.useFakeTimers();
  try {
    const readout = (timer: Timer) => (
      <AuthProvider>
        <TimerReadout full timer={timer} />
      </AuthProvider>
    );
    const start = Date.UTC(2027, 0, 1, 18);
    const paused = pause(startTimer(start), start + 60_000);
    vi.setSystemTime(start + 60_000);
    const view = renderWithProviders(readout(paused));
    vi.setSystemTime(start + 180_000);
    view.rerender(readout(resume(paused, Date.now())));
    expect(screen.getByRole('timer')).toHaveTextContent('00:01:00');
    expect(screen.getByText('2 minutes on break')).toBeVisible();
  } finally {
    vi.useRealTimers();
  }
});
