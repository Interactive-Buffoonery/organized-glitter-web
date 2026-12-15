import { AuthContext } from '@/contexts/AuthContext';
import { expect, it } from 'vitest';
import { GooglePhotosConnectionContext } from '@/hooks/useGooglePhotosPreference';
import { renderWithProviders, screen, userEvent } from '@/test-utils';
import { ProgressPhotoImport } from './ProgressPhotoImport';

it('offers a batch of Google Photos in the connected progress importer', async () => {
  const user = userEvent.setup();
  renderWithProviders(
    <AuthContext.Provider
      value={{
        user: { id: 'example', created: '', updated: '' },
        isAuthenticated: true,
        isLoading: false,
        initialCheckComplete: true,
        signOut: async () => ({ success: true, error: null }),
      }}
    >
      <GooglePhotosConnectionContext.Provider
        value={{
          key: 'example',
          enabled: true,
          clientId: 'example',
          connection: {
            token: 'example',
            email: 'photos@example.com',
            expiresAt: Date.now() + 3600000,
          },
          connect: () => {},
          disconnect: () => {},
          expire: () => {},
        }}
      >
        <ProgressPhotoImport disabled={false} kind="kit" parentId="project" notes={[]} />
      </GooglePhotosConnectionContext.Provider>
    </AuthContext.Provider>
  );
  await user.click(screen.getByRole('button', { name: 'Import photos' }));
  await user.click(await screen.findByRole('button', { name: 'Choose progress photos' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Google Photos' }));
  expect(await screen.findByRole('button', { name: 'Choose photos' })).toBeVisible();
  expect(screen.getByText(/Choose up to 20 photos/)).toBeVisible();
});
