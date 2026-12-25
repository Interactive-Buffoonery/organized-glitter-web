import { setupGlobalAuthClear } from '@/services/auth';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { clearMock } = vi.hoisted(() => ({
  clearMock: vi.fn(),
}));

vi.mock('@/lib/pocketbase', () => ({
  pb: {
    authStore: {
      token: '',
      record: null,
      onChange: vi.fn(() => () => undefined),
      clear: clearMock,
    },
  },
}));

vi.mock('@/utils/logger', () => import('@/test-utils/logger'));

describe('auth storage cleanup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    delete (window as Window & { clearOrganizedGlitterAuth?: () => void })
      .clearOrganizedGlitterAuth;
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('clears PocketBase auth and known browser auth keys', async () => {
    localStorage.setItem('pocketbase_auth', 'token');
    localStorage.setItem('pb_user', 'user');
    localStorage.setItem('diamond-art-auth-token-v1', 'token');
    localStorage.setItem('unrelated', 'keep');
    sessionStorage.setItem('pocketbase_auth_token', 'token');
    sessionStorage.setItem('pb_session', 'session');
    sessionStorage.setItem('unrelated', 'keep');

    setupGlobalAuthClear();
    await window.clearOrganizedGlitterAuth?.();

    expect(clearMock).toHaveBeenCalledOnce();
    expect(localStorage.getItem('pocketbase_auth')).toBeNull();
    expect(localStorage.getItem('pb_user')).toBeNull();
    expect(localStorage.getItem('diamond-art-auth-token-v1')).toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('keep');
    expect(sessionStorage.getItem('pocketbase_auth_token')).toBeNull();
    expect(sessionStorage.getItem('pb_session')).toBeNull();
    expect(sessionStorage.getItem('unrelated')).toBe('keep');
  });
});
