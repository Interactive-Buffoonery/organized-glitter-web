import { loginWithPassword, registerWithPassword } from '@/services/auth';
import { deletionIntents } from '@/services/accountDeletion/intentStore';
import { AccountDeletionError } from '@/services/accountDeletion/types';
import { ClientResponseError } from 'pocketbase';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authStore, authWithPasswordMock, createMock, requestVerificationMock, resetAuthStore } =
  vi.hoisted(() => {
    type AuthRecord = { id: string; email?: string; verified?: boolean };
    const listeners: Array<(token: string, record: AuthRecord | null) => void> = [];
    let token = '';
    let record: AuthRecord | null = null;

    const updateAuthStore = (nextToken: string, nextRecord: AuthRecord | null) => {
      token = nextToken;
      record = nextRecord;
      listeners.forEach(listener => listener(token, record));
    };

    return {
      authStore: {
        get token() {
          return token;
        },
        get record() {
          return record;
        },
        get isValid() {
          return Boolean(token && record);
        },
        onChange: vi.fn((listener: (token: string, record: AuthRecord | null) => void) => {
          listeners.push(listener);
        }),
        save: vi.fn(updateAuthStore),
        clear: vi.fn(() => updateAuthStore('', null)),
      },
      authWithPasswordMock: vi.fn(),
      createMock: vi.fn(),
      requestVerificationMock: vi.fn(),
      resetAuthStore: () => updateAuthStore('', null),
    };
  });

vi.mock('pocketbase', async importOriginal => {
  const actual = await importOriginal<typeof import('pocketbase')>();
  return {
    ...actual,
    default: class {
      authStore = { clear: vi.fn() };
      collection() {
        return { authWithPassword: authWithPasswordMock };
      }
    },
  };
});

vi.mock('@/services/accountDeletion/intentStore', () => ({
  deletionIntents: {
    applyAuthIfClear: vi.fn(async (_backend, _account, apply: () => boolean) => apply()),
  },
}));

vi.mock('@/lib/pocketbase', () => ({
  pb: {
    baseURL: 'http://127.0.0.1:8090',
    authStore,
    collection: vi.fn(() => ({
      authWithPassword: authWithPasswordMock,
      create: createMock,
      requestVerification: requestVerificationMock,
    })),
  },
}));

vi.mock('@/utils/logger', () => ({
  createLogger: () => ({
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

it('offers verification recovery when sending fails after registration', async () => {
  createMock.mockResolvedValueOnce({ id: 'new-user' });
  requestVerificationMock.mockRejectedValueOnce(new Error('Offline'));
  const result = await registerWithPassword({
    username: 'crafter',
    email: 'crafter@example.test',
    password: 'example-password',
    confirmPassword: 'example-password',
  });
  expect(result).toMatchObject({ success: true, reason: 'verification_request_failed' });
});

describe('local auth service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAuthStore();
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
      })
    );
  });

  // These admission failures must remain actionable without installing the new session.
  it.each(['pending', 'storage'] as const)(
    'preserves the %s deletion admission error during password login',
    async reason => {
      authWithPasswordMock.mockResolvedValue({
        token: 'new-session-token',
        record: { id: 'user-1', verified: true },
      });
      const error = new AccountDeletionError(reason);
      vi.mocked(deletionIntents.applyAuthIfClear).mockRejectedValueOnce(error);

      await expect(
        loginWithPassword({ email: 'sarah@example.test', password: 'password-123' })
      ).resolves.toEqual({ success: false, error: error.message });
      expect(authStore.save).not.toHaveBeenCalled();
      expect(authStore.clear).not.toHaveBeenCalled();
      expect(authStore.token).toBe('');
    }
  );

  it('clears auth and rejects login for an unverified user', async () => {
    authWithPasswordMock.mockImplementation(() => {
      const authData = {
        token: 'unverified-session-token',
        record: {
          id: 'user-1',
          email: 'sarah@example.test',
          verified: false,
        },
      };
      return Promise.resolve(authData);
    });

    const result = await loginWithPassword({
      email: 'sarah@example.test',
      password: 'password-123',
    });

    expect(result).toEqual({
      success: false,
      error:
        'Your email address must be verified before you can sign in. Check your inbox and spam folder, or request a new verification email.',
      recovery: {
        type: 'email-verification',
        email: 'sarah@example.test',
      },
    });
    expect(authStore.clear).not.toHaveBeenCalled();
  });

  it('reports a wrong password without a connection check', async () => {
    authWithPasswordMock.mockRejectedValue(
      new ClientResponseError({
        url: 'http://127.0.0.1:8090/api/collections/users/auth-with-password',
        status: 400,
        response: { message: 'Failed to authenticate.' },
      })
    );

    await expect(
      loginWithPassword({ email: 'sarah@example.test', password: 'wrong-password' })
    ).resolves.toStrictEqual({
      success: false,
      error:
        'The email or password you entered is incorrect. Please check your credentials and try again.',
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reports a connection error when a generic login failure is followed by an unreachable server', async () => {
    authWithPasswordMock.mockRejectedValueOnce(new Error());
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(
      loginWithPassword({ email: 'crafter@example.test', password: 'example-password' })
    ).resolves.toStrictEqual({
      success: false,
      error: 'Connection error. Please check your internet connection and try again.',
    });
    expect(fetch).toHaveBeenCalledWith('http://127.0.0.1:8090/api/health', expect.any(Object));
  });

  it('does not dispatch a password login when the session cannot be tracked', async () => {
    localStorage.clear();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage is blocked', 'SecurityError');
    });

    try {
      await expect(
        loginWithPassword({ email: 'sarah@example.test', password: 'password-123' })
      ).resolves.toStrictEqual({
        success: false,
        error: 'Your session changed. Please try signing in again.',
      });
    } finally {
      setItem.mockRestore();
    }
    expect(authWithPasswordMock).not.toHaveBeenCalled();
  });

  it('does not replace a newer session when an earlier password login succeeds', async () => {
    let resolveLogin!: (authData: unknown) => void;
    authWithPasswordMock.mockReturnValue(
      new Promise(resolve => {
        resolveLogin = resolve;
      })
    );

    const login = loginWithPassword({
      email: 'sarah@example.test',
      password: 'password-123',
    });
    await vi.waitFor(() => expect(authWithPasswordMock).toHaveBeenCalledOnce());
    authStore.save('new-session-token', {
      id: 'user-2',
      email: 'newer@example.test',
      verified: true,
    });
    resolveLogin({ token: 'earlier-token', record: { id: 'user-1', verified: true } });

    await expect(login).resolves.toStrictEqual({
      success: false,
      error: 'Your session changed. Please try signing in again.',
    });
    expect(authStore.token).toBe('new-session-token');
    expect(authStore.record?.id).toBe('user-2');
  });

  it('does not clear a newer session when an earlier password login is rejected', async () => {
    let rejectLogin!: (error: unknown) => void;
    authWithPasswordMock.mockReturnValue(
      new Promise((_, reject) => {
        rejectLogin = reject;
      })
    );

    const login = loginWithPassword({
      email: 'sarah@example.test',
      password: 'password-123',
    });
    await vi.waitFor(() => expect(authWithPasswordMock).toHaveBeenCalledOnce());

    authStore.save('new-session-token', {
      id: 'user-2',
      email: 'newer@example.test',
      verified: true,
    });
    rejectLogin(
      new ClientResponseError({
        url: 'http://127.0.0.1:8090/api/collections/users/auth-with-password',
        status: 403,
        response: {
          message: "The request doesn't satisfy the collection requirements to authenticate.",
        },
      })
    );

    await expect(login).resolves.toMatchObject({
      success: false,
      recovery: { type: 'email-verification' },
    });
    expect(authStore.clear).not.toHaveBeenCalled();
    expect(authStore.token).toBe('new-session-token');
    expect(authStore.record?.id).toBe('user-2');
  });
});
