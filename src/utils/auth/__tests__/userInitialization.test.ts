import { expect, it, vi } from 'vitest';
import { initializeUser } from '../userInitialization';

it('starts when a WebView provides Storage but no localStorage', () => {
  // jsdom always provides storage, unlike a WebView with DOM storage disabled.
  vi.stubGlobal('localStorage', null);
  try {
    expect(initializeUser).not.toThrow();
  } finally {
    vi.unstubAllGlobals();
  }
});
