import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthMenu } from '../AuthMenu';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/components/profile/AvatarDisplay', () => ({ default: () => null }));
vi.mock('../InstallAppDialog', () => ({ InstallAppDialog: () => null }));
vi.mock('../useAccountMenuActions', () => ({
  useAccountMenuActions: () => ({
    isSigningOut: false,
    showInstallOption: false,
    showInstallDialog: false,
    setShowInstallDialog: vi.fn(),
    isIOSSafari: false,
    isMacSafari: false,
    handleFeedback: vi.fn(),
    handleInstallClick: vi.fn(),
    handleLogout: vi.fn(),
  }),
}));

describe('AuthMenu', () => {
  it('links to profile settings', async () => {
    render(
      <MemoryRouter>
        <AuthMenu avatarConfig={{} as never} userName="serabi" />
      </MemoryRouter>
    );
    await userEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(await screen.findByRole('menuitem', { name: 'Profile & settings' })).toHaveAttribute(
      'href',
      '/profile'
    );
  });
});
