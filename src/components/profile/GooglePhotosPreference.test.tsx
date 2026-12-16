import { afterEach, expect, it, vi } from 'vitest';
import { GooglePhotosProvider } from '@/contexts/GooglePhotosProvider';
import { AuthContext } from '@/contexts/AuthContext';
import { GooglePhotosButton } from '@/components/image/GooglePhotosButton';
import { renderWithProviders, screen, userEvent } from '@/test-utils';
import { GooglePhotosPreference } from './GooglePhotosPreference';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('requires consent, reuses access and forgets the Google account on expiry or sign-out', async () => {
  vi.stubEnv('VITE_GOOGLE_PHOTOS_CLIENT_ID', 'example.apps.googleusercontent.com');
  vi.stubEnv('VITE_GOOGLE_PHOTOS_ENABLED', 'true');
  vi.stubEnv('VITE_DEPLOYMENT_ENVIRONMENT', 'preview');
  vi.stubEnv('VITE_APP_URL', 'https://beta.organizedglitter.app');
  const user = userEvent.setup();
  const request = vi.fn();
  const initTokenClient = vi.fn(({ callback, scope }) => ({
    requestAccessToken: () => callback(request(scope)),
  }));
  vi.stubGlobal('google', { accounts: { oauth2: { initTokenClient } } });
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ email: 'photos@example.com', email_verified: true }))
    .mockResolvedValueOnce(Response.json({ email: 'photos@example.com', email_verified: true }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  vi.stubGlobal('fetch', fetch);
  request
    .mockReturnValueOnce({ error: 'access_denied' })
    .mockImplementation(scope => ({ scope, access_token: 'private-token', expires_in: 3600 }));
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
      <GooglePhotosProvider>
        <GooglePhotosPreference />
        <GooglePhotosButton onPhoto={() => {}} />
      </GooglePhotosProvider>
    </AuthContext.Provider>
  );
  const { rerender } = renderWithProviders(view('first'));
  const picker = () => screen.queryByRole('button', { name: 'Google Photos' });
  const toggle = () => screen.getByRole('switch', { name: 'Google Photos' });
  expect(picker()).toBeNull();
  await user.click(toggle());
  const connect = () => screen.findByRole('button', { name: 'Continue with Google' });
  await user.click(await connect());
  expect(await screen.findByRole('alert')).toHaveTextContent('connect');
  expect(picker()).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  await user.click(await connect());
  expect(await screen.findByText('photos@example.com')).toBeVisible();
  expect(JSON.stringify(localStorage)).not.toMatch(/photos@example|private-token/);
  await user.click(screen.getByRole('button', { name: 'Google Photos' }));
  await user.click(await screen.findByRole('button', { name: 'Choose photo' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('expired');
  expect(request).toHaveBeenCalledTimes(2);
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByText('photos@example.com')).toBeNull();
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
  request.mockImplementationOnce(scope => ({
    scope,
    access_token: 'short-lived',
    expires_in: 600,
  }));
  await user.click(screen.getByRole('button', { name: 'Reconnect' }));
  await user.click(await connect());
  expect(await screen.findByText('photos@example.com')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Google Photos' }));
  expect(await connect()).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  rerender(view('second'));
  expect(screen.queryByText('photos@example.com')).toBeNull();
  rerender(view('first'));
  expect(screen.queryByText('photos@example.com')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Disconnect' }));
  expect(picker()).toBeNull();
});
