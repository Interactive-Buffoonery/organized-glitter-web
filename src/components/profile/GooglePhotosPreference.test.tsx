import { afterEach, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/AuthContext';
import { GooglePhotosButton } from '@/components/image/GooglePhotosButton';
import { renderWithProviders, screen, userEvent } from '@/test-utils';
import { GooglePhotosPreference } from './GooglePhotosPreference';

afterEach(() => vi.unstubAllEnvs());

it('shows the picker only for the account that opted in and hides it on opt-out', async () => {
  vi.stubEnv('VITE_GOOGLE_PHOTOS_CLIENT_ID', 'example.apps.googleusercontent.com');
  vi.stubEnv('VITE_GOOGLE_PHOTOS_ENABLED', 'true');
  vi.stubEnv('VITE_DEPLOYMENT_ENVIRONMENT', 'preview');
  vi.stubEnv('VITE_APP_URL', 'https://beta.organizedglitter.app');
  const user = userEvent.setup();
  const view = (id: string) => (
    <AuthContext.Provider
      value={{
        user: { id, created: '', updated: '' },
        isAuthenticated: true,
        isLoading: false,
        initialCheckComplete: true,
        signOut: async () => ({ success: true, error: null }),
      }}
    >
      <GooglePhotosPreference />
      <GooglePhotosButton onPhoto={() => {}} />
    </AuthContext.Provider>
  );
  const { rerender } = renderWithProviders(view('first'));
  const picker = () => screen.queryByRole('button', { name: 'Google Photos' });
  const toggle = () => screen.getByRole('switch', { name: 'Google Photos' });
  expect(picker()).toBeNull();
  await user.click(toggle());
  expect(picker()).not.toBeNull();
  vi.stubEnv('VITE_DEPLOYMENT_ENVIRONMENT', 'production');
  rerender(view('first'));
  expect(screen.queryByRole('switch', { name: 'Google Photos' })).toBeNull();
  expect(picker()).toBeNull();
  vi.stubEnv('VITE_DEPLOYMENT_ENVIRONMENT', 'preview');
  vi.stubEnv('VITE_GOOGLE_PHOTOS_ENABLED', 'false');
  rerender(view('first'));
  expect(picker()).toBeNull();
  vi.stubEnv('VITE_GOOGLE_PHOTOS_ENABLED', 'true');
  rerender(view('second'));
  expect(picker()).toBeNull();
  rerender(view('first'));
  expect(picker()).not.toBeNull();
  await user.click(toggle());
  expect(picker()).toBeNull();
});
