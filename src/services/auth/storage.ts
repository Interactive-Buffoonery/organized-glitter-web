import { pb } from '@/lib/pocketbase';
import { authLogger } from './shared';

function clearAuthKeys(storage: Storage) {
  const keys = Object.keys(storage).filter(
    key =>
      key.startsWith('pocketbase_auth') ||
      key.startsWith('pb_') ||
      key.startsWith('diamond-art-auth-token')
  );
  keys.forEach(key => storage.removeItem(key));
}

const clearAllAuthData = async (): Promise<void> => {
  try {
    pb.authStore.clear();

    clearAuthKeys(localStorage);
    clearAuthKeys(sessionStorage);

    authLogger.debug('Successfully cleared all auth data');
  } catch (error) {
    authLogger.error('Error clearing auth data:', error);
    throw error;
  }
};

export const setupGlobalAuthClear = (): (() => void) => {
  if (typeof window === 'undefined' || !import.meta.env.DEV) return () => undefined;

  const debugWindow = window as Window & {
    clearOrganizedGlitterAuth?: () => Promise<void>;
  };
  debugWindow.clearOrganizedGlitterAuth = clearAllAuthData;
  authLogger.debug('Global auth clear function available: window.clearOrganizedGlitterAuth()');

  return () => {
    if (debugWindow.clearOrganizedGlitterAuth === clearAllAuthData) {
      delete debugWindow.clearOrganizedGlitterAuth;
    }
  };
};
