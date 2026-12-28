import { toast } from 'sonner';
import { AuthContext } from '@/contexts/AuthContext';
// pb-boundary-ignore
import { pb } from '@/lib/pocketbase';
import {
  createMockUser,
  expect,
  it,
  renderWithProviders,
  screen,
  userEvent,
  vi,
  waitFor,
} from '@/test-utils';
import Profile from '../Profile';

it('reports a rejected timezone update once', async () => {
  const account = {
    ...createMockUser(),
    timezone:
      Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Tokyo'
        ? 'America/New_York'
        : 'Asia/Tokyo',
  };
  // The signed-in navigation reads dashboard settings on mount.
  vi.spyOn(pb.collection('user_dashboard_settings'), 'getFirstListItem').mockResolvedValue({
    id: 'settings',
    collectionId: 'settings',
    collectionName: 'user_dashboard_settings',
    vertical_enabled: { diamond_painting: true, coloring_books: false },
  });
  // Supply the profile but reject the write at the PocketBase boundary.
  const users = pb.collection('users');
  vi.spyOn(pb.authStore, 'record', 'get').mockReturnValue(account);
  vi.spyOn(pb.authStore, 'isValid', 'get').mockReturnValue(true);
  vi.spyOn(pb.authStore, 'token', 'get').mockReturnValue('example');
  vi.spyOn(users, 'getOne').mockResolvedValue({
    ...account,
    collectionId: 'users',
    collectionName: 'users',
  });
  vi.spyOn(users, 'update').mockRejectedValue(new Error('Offline'));
  const user = userEvent.setup();
  const start = toast.getHistory().length;
  renderWithProviders(
    <AuthContext.Provider
      value={{
        user: account,
        isAuthenticated: true,
        isLoading: false,
        initialCheckComplete: true,
        signOut: async () => ({ success: true, error: null }),
      }}
    >
      <Profile />
    </AuthContext.Provider>
  );
  await user.click(await screen.findByRole('button', { name: 'Auto-detect' }));
  await waitFor(() =>
    expect(
      toast
        .getHistory()
        .slice(start)
        .filter(item => 'type' in item && item.type === 'error')
    ).toHaveLength(1)
  );
});
