import { afterEach, expect, it, vi } from 'vitest';
import { collectionsEnabled, collectionSpinsEnabled } from './flags';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('limits production-backed collections and spins to their enabled beta flags', () => {
  vi.stubGlobal('location', new URL('https://beta.organizedglitter.app'));
  vi.stubEnv('VITE_POCKETBASE_URL', 'https://data.organizedglitter.app');
  vi.stubEnv('OG_BETA_SITE', 'true');
  vi.stubEnv('OG_BETA_FEATURES', 'og-collections');
  expect(collectionsEnabled()).toBe(true);
  expect(collectionSpinsEnabled()).toBe(false);

  vi.stubEnv('OG_BETA_FEATURES', 'og-collections,og-collection-randomizer');
  expect(collectionSpinsEnabled()).toBe(true);
  vi.stubGlobal('location', new URL('https://organizedglitter.app'));
  expect(collectionsEnabled()).toBe(false);
  expect(collectionSpinsEnabled()).toBe(false);
});
