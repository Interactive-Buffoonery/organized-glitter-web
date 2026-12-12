import { AuthProvider } from '@/contexts/AuthContext';
import { pb } from '@/lib/pocketbase';
import { clearTestSession, signInForTest } from '@/services/auth/__tests__/testSession';
import { act, afterEach, expect, it, renderWithProviders, screen } from '@/test-utils';
import { WhatsNewGate } from '../WhatsNewGate';

afterEach(() => {
  act(clearTestSession);
  localStorage.clear();
});

it('skips the current release after welcome, while still showing it to a returning account', async () => {
  renderWithProviders(
    <AuthProvider>
      <WhatsNewGate />
    </AuthProvider>,
    { initialRoute: '/overview' }
  );

  const finishWelcome = () =>
    pb.authStore.save(pb.authStore.token, {
      ...pb.authStore.record,
      coloring_walkthrough_seen: true,
    });
  act(() => signInForTest('new-crafter'));
  act(finishWelcome);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  act(() => {
    signInForTest('returning-crafter');
    finishWelcome();
  });
  expect(await screen.findByRole('dialog', { name: "What's new" })).toBeVisible();

  act(() => {
    signInForTest('new-crafter');
    finishWelcome();
  });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
