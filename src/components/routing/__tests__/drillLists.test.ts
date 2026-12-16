import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it.each([
  ['https://organizedglitter.app', 'og-spare-drills,og-custom-colors', []],
  ['https://beta.organizedglitter.app', '', []],
  ['https://beta.organizedglitter.app', 'og-spare-drills', ['/options/spare-drills']],
  ['https://beta.organizedglitter.app', 'og-custom-colors', ['/options/custom-colors']],
] as const)('limits direct list URLs on %s with flags %s', async (origin, flags, expected) => {
  vi.stubGlobal('location', new URL(origin));
  vi.stubEnv('OG_BETA_SITE', 'true');
  vi.stubEnv('OG_BETA_FEATURES', flags);
  const { APP_ROUTES } = await import('../routeDefinitions');
  expect(
    APP_ROUTES.filter(route =>
      ['/options/spare-drills', '/options/custom-colors'].includes(route.path)
    ).map(route => route.path)
  ).toEqual(expected);
});
