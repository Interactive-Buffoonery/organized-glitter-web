import '@testing-library/jest-dom/vitest';
import { Routes, Route, Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { ClientResponseError } from 'pocketbase';
import EmailConfirmation from '../EmailConfirmation';
import { toast } from 'sonner';
import { AuthContext } from '@/contexts/AuthContext';
// pb-boundary-ignore
import { pb } from '@/lib/pocketbase';
import {
  act,
  fireEvent,
  afterEach,
  beforeEach,
  createMockUser,
  expect,
  it,
  renderWithProviders,
  screen,
  userEvent,
  vi,
} from '@/test-utils';
import ChangeEmail from '../ChangeEmail';
import ForgotPassword from '../ForgotPassword';
import ConfirmEmailChange from '../ConfirmEmailChange';

// Control PocketBase responses without delivering real account emails.
const users = pb.collection('users');
const session = {
  user: createMockUser(),
  isAuthenticated: true,
  isLoading: false,
  initialCheckComplete: true,
  signOut: async () => ({ success: true, error: null }),
};

beforeEach(() => {
  // The signed-in navigation reads dashboard settings on mount.
  vi.spyOn(pb.collection('user_dashboard_settings'), 'getFirstListItem').mockResolvedValue({
    id: 'settings',
    collectionId: 'settings',
    collectionName: 'user_dashboard_settings',
    vertical_enabled: { diamond_painting: true, coloring_books: false },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it.each([
  ['New email address', ChangeEmail, 'Send confirmation email', 'requestEmailChange'],
  ['Email', ForgotPassword, 'Send reset link', 'requestPasswordReset'],
] as const)('locks the recipient during %s submission', async (label, Page, action, method) => {
  vi.spyOn(users, method).mockReturnValue(new Promise<boolean>(() => {}));
  const user = userEvent.setup();
  renderWithProviders(
    <AuthContext.Provider value={session}>
      <Page />
    </AuthContext.Provider>
  );
  const input = screen.getByLabelText(label);
  await user.type(input, 'new@example.test');
  await user.click(screen.getByRole('button', { name: action }));
  await user.type(input, 'x');
  expect(input).toHaveValue('new@example.test');
  expect(input).toHaveFocus();
});

it('keeps email change available for retry after rejection', async () => {
  vi.spyOn(users, 'requestEmailChange').mockRejectedValue(new ClientResponseError({ status: 429 }));
  const user = userEvent.setup();
  renderWithProviders(
    <AuthContext.Provider value={session}>
      <ChangeEmail />
    </AuthContext.Provider>
  );
  await user.type(screen.getByLabelText('New email address'), 'new@example.test');
  await user.click(screen.getByRole('button', { name: 'Send confirmation email' }));
  await user.type(screen.getByLabelText('New email address'), 'x');
  expect(screen.getByLabelText('New email address')).toHaveValue('new@example.testx');
  expect(toast.getHistory().at(-1)).toMatchObject({
    type: 'error',
    description: 'Too many requests. Please wait a moment and try again.',
  });
});

it('explains how to finish registration when verification delivery failed', async () => {
  vi.spyOn(users, 'requestVerification').mockResolvedValue(true);
  const user = userEvent.setup();
  function Help() {
    const navigate = useNavigate();
    return <button onClick={() => navigate(-1)}>Return</button>;
  }
  renderWithProviders(
    <AuthContext.Provider value={{ ...session, user: null, isAuthenticated: false }}>
      <Link to="/help">Leave confirmation</Link>
      <Routes>
        <Route
          path="/"
          element={
            <Navigate
              to="/email-confirmation"
              state={{ resend: true, email: 'new+kit@example.test' }}
            />
          }
        />
        <Route path="/email-confirmation" element={<EmailConfirmation />} />
        <Route path="/help" element={<Help />} />
      </Routes>
    </AuthContext.Provider>
  );
  expect(await screen.findByText('Resend verification email')).toBeInTheDocument();
  expect(screen.getByText(/account was created.*couldn’t send/i)).toBeInTheDocument();
  const contact = new URL(
    screen.getByRole('link', { name: 'Contact for help' }).getAttribute('href')!
  );
  expect(contact.protocol).toBe('mailto:');
  expect(contact.searchParams.get('body')).toContain('new+kit@example.test');
  await user.click(screen.getByRole('button', { name: 'Resend' }));
  expect(await screen.findByText('Check your email')).toBeInTheDocument();
  await user.click(screen.getByText('Leave confirmation'));
  await user.click(screen.getByRole('button', { name: 'Return' }));
  expect(await screen.findByText('Check your email')).toBeInTheDocument();
});

it('stays on sign-in when a pending resend succeeds after leaving', async () => {
  let finish!: (sent: boolean) => void;
  vi.spyOn(users, 'requestVerification').mockReturnValue(
    new Promise<boolean>(resolve => {
      finish = resolve;
    })
  );
  const user = userEvent.setup();
  renderWithProviders(
    <AuthContext.Provider value={{ ...session, user: null, isAuthenticated: false }}>
      <Routes>
        <Route
          path="/"
          element={
            <Navigate
              to="/email-confirmation"
              state={{ resend: true, email: 'new@example.test' }}
            />
          }
        />
        <Route path="/email-confirmation" element={<EmailConfirmation />} />
        <Route path="/login" element={<p>Sign in here</p>} />
      </Routes>
    </AuthContext.Provider>
  );
  await user.click(await screen.findByRole('button', { name: 'Resend' }));
  await user.click(screen.getByRole('button', { name: 'Back to sign in' }));
  await act(async () => finish(true));
  expect(screen.getByText('Sign in here')).toBeInTheDocument();
});

it('stays on the chosen page after leaving a confirmed email change', async () => {
  vi.spyOn(users, 'confirmEmailChange').mockResolvedValue(true);
  const user = userEvent.setup();
  function Destination() {
    return <p>{useLocation().pathname}</p>;
  }
  renderWithProviders(
    <AuthContext.Provider value={session}>
      <Link to="/help">Help page</Link>
      <Routes>
        <Route path="/confirm/:token" element={<ConfirmEmailChange />} />
        <Route path="*" element={<Destination />} />
      </Routes>
    </AuthContext.Provider>,
    { initialRoute: '/confirm/example' }
  );
  await user.type(screen.getByLabelText('Current password'), 'example-password');
  // Advance the redirect deadline without waiting in real time.
  vi.useFakeTimers();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Confirm email change' }));
  });
  expect(screen.getByText('Email change complete')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Help page'));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3000);
  });
  expect(screen.getByText('/help')).toBeInTheDocument();
});
