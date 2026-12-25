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

const { navigateMock, useLocationMock, registerWithPasswordMock, posthogCaptureMock, toastMock } =
  vi.hoisted(() => ({
    navigateMock: vi.fn(),
    useLocationMock: vi.fn(),
    registerWithPasswordMock: vi.fn(),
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
  default: ({
    onSubmit,
  }: {
    onSubmit: (data: {
      email: string;
      password: string;
      confirmPassword: string;
      username: string;
    }) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onSubmit({
          email: 'test@example.com',
          password: 'password123',
          confirmPassword: 'password123',
          username: 'testuser',
        })
      }
    >
      Submit register
    </button>
  ),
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
  registerWithPassword: (...args: unknown[]) => registerWithPasswordMock(...args),
  loginWithOAuth2: vi.fn(),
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

import Register from '../Register';

describe('Register page', () => {
  beforeEach(() => {
    navigateMock.mockReset();
    registerWithPasswordMock.mockReset().mockResolvedValue({ success: true });
    posthogCaptureMock.mockReset();
    toastMock.mockReset();
  });

  it('carries the preserved destination through email confirmation after registration', async () => {
    const user = userEvent.setup();
    useLocationMock.mockReturnValue({
      pathname: '/register',
      search: '',
      hash: '',
      state: {
        from: {
          pathname: '/dashboard',
          search: '?status=wishlist',
          hash: '',
        },
      },
    });

    renderWithProviders(<Register />);

    await user.click(screen.getByRole('button', { name: 'Submit register' }));

    await waitFor(() => {
      expect(registerWithPasswordMock).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
        confirmPassword: 'password123',
        username: 'testuser',
      });
      expect(posthogCaptureMock).toHaveBeenCalledWith('registration_started', {
        auth_method: 'password',
        auth_provider: 'email',
        auth_entrypoint: 'register',
      });
      expect(posthogCaptureMock).toHaveBeenCalledWith('auth_registration_succeeded', {
        auth_method: 'password',
        auth_provider: 'email',
        auth_entrypoint: 'register',
        requires_email_verification: true,
      });
      expect(navigateMock).toHaveBeenCalledWith('/email-confirmation', {
        state: {
          email: 'test@example.com',
          from: {
            pathname: '/dashboard',
            search: '?status=wishlist',
            hash: '',
          },
        },
        replace: true,
      });
    });
  });
});
