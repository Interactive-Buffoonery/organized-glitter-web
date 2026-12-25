import './mockMainLayout';
import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';
import {
  renderWithProviders,
  screen,
  waitFor,
  userEvent,
  describe,
  it,
  expect,
  beforeEach,
} from '../../test-utils';

const { navigateMock, useLocationMock, loginWithPasswordMock, posthogCaptureMock, toastMock } =
  vi.hoisted(() => ({
    navigateMock: vi.fn(),
    useLocationMock: vi.fn(),
    loginWithPasswordMock: vi.fn(),
    posthogCaptureMock: vi.fn(),
    toastMock: vi.fn(),
  }));

vi.mock('@/services/analytics-preference', () => ({
  captureAccountAnalyticsEvent: posthogCaptureMock,
}));

const authState = {
  isAuthenticated: false,
  isLoading: false,
  initialCheckComplete: true,
};

vi.mock('react-router-dom', async importOriginal => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigateMock,
  useLocation: () => useLocationMock(),
}));

vi.mock('@/components/auth/AuthForm', () => ({
  default: (props: {
    onSubmit: (data: { email: string; password: string }) => void;
    error?: string;
    verificationEmail?: string;
  }) => {
    return (
      <button
        type="button"
        onClick={() => props.onSubmit({ email: 'test@example.com', password: 'password123' })}
      >
        Submit login
      </button>
    );
  },
}));

vi.mock('@/components/auth/SocialLogin', () => ({
  default: () => null,
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => authState,
}));

vi.mock('@posthog/react', () => ({
  usePostHog: () => ({ capture: posthogCaptureMock }),
}));

vi.mock('@/services/auth', () => ({
  loginWithPassword: (...args: unknown[]) => loginWithPasswordMock(...args),
  loginWithOAuth2: vi.fn(),
  isAuthenticated: () => true,
  getCurrentUser: () => ({ id: 'user-123' }),
  getCurrentUserId: () => 'user-123',
}));

vi.mock('@/lib/notifications', () => ({
  notify: toastMock,
}));

vi.mock('@/hooks/useAppReady', () => ({
  useAppReady: vi.fn(),
  useHideSplash: vi.fn(),
}));

vi.mock('@/utils/logger', () => ({
  createLogger: () => ({
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

import Login from '../Login';

const dashboardLocation = {
  pathname: '/login',
  search: '',
  hash: '',
  state: {
    from: {
      pathname: '/dashboard',
      search: '?status=wishlist',
      hash: '',
    },
  },
};

describe('Login page', () => {
  beforeEach(() => {
    navigateMock.mockReset();
    useLocationMock.mockReset().mockReturnValue({
      pathname: '/login',
      search: '',
      hash: '',
      state: undefined,
    });
    loginWithPasswordMock.mockReset().mockResolvedValue({ success: true });
    posthogCaptureMock.mockReset();
    toastMock.mockReset();

    authState.isAuthenticated = false;
    authState.isLoading = false;
    authState.initialCheckComplete = true;
  });

  it('redirects already-authenticated users to their preserved destination', async () => {
    authState.isAuthenticated = true;
    useLocationMock.mockReturnValue(dashboardLocation);

    renderWithProviders(<Login />);

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith('/dashboard?status=wishlist', { replace: true });
    });
  });

  it('returns password logins to the preserved destination', async () => {
    const user = userEvent.setup();
    useLocationMock.mockReturnValue(dashboardLocation);

    renderWithProviders(<Login />);

    await user.click(screen.getByRole('button', { name: 'Submit login' }));

    await waitFor(() => {
      expect(loginWithPasswordMock).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      });
      expect(posthogCaptureMock).toHaveBeenCalledWith('auth_login_succeeded', {
        auth_method: 'password',
        auth_provider: 'email',
        auth_entrypoint: 'login',
      });
      expect(navigateMock).toHaveBeenCalledWith('/dashboard?status=wishlist', { replace: true });
    });
  });

  it('falls back to overview when the preserved destination is invalid', async () => {
    authState.isAuthenticated = true;
    useLocationMock.mockReturnValue({
      pathname: '/login',
      search: '',
      hash: '',
      state: {
        from: {
          pathname: 'https://evil.com',
        },
      },
    });

    renderWithProviders(<Login />);

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith('/overview', { replace: true });
    });
  });
});
