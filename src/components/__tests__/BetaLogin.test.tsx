// @vitest-environment-options {"url":"https://beta.organizedglitter.app/login"}
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import {
  getAnalyticsEnabled,
  initializeAnalyticsPreference,
  setBetaChoice,
} from '@/services/analytics-preference';
import { BetaParticipation } from '../BetaParticipation';

it('shows sign-in without starting replay for a signed-out beta visitor', () => {
  const stop = initializeAnalyticsPreference();
  try {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/login']}>
        <BetaParticipation>Sign in</BetaParticipation>
      </MemoryRouter>
    );
    expect(screen.getByText('Sign in')).toBeVisible();
    unmount();
    setBetaChoice('replay');
    expect(localStorage.getItem('og:beta:participation:v1')).toBe('replay');
    expect(getAnalyticsEnabled()).toBe(false);
  } finally {
    setBetaChoice(null);
    stop();
  }
});
