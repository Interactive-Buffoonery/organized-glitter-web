import { test } from '@playwright/test';

import { getLocalE2ESkipReason, isLocalUrl } from './local-targets';

export { getLocalE2ESkipReason, isLocalUrl };

export const requireFixtureOrSkip = (message: string): never => {
  const suite = process.env.E2E_QA_SUITE;
  if (process.env.CI || suite === 'smoke' || suite === 'full') throw new Error(message);

  test.skip(true, message);
};

/**
 * Refuse mutating E2E work against non-loopback app/PocketBase URLs.
 * Managed local smoke/full runs fail when their target contract is broken.
 * Hosted preview runs skip instead, so they stay readable while mutations
 * remain blocked.
 */
export const assertLocalE2ETargets = ({
  appUrl,
  pocketBaseUrl,
  specName,
}: {
  appUrl: string | undefined;
  pocketBaseUrl: string | undefined;
  specName: string;
}) => {
  const reason = getLocalE2ESkipReason({ appUrl, pocketBaseUrl, specName });
  if (reason === null) return;
  const suite = process.env.E2E_QA_SUITE;
  if (suite === 'smoke' || suite === 'full') throw new Error(reason);
  test.skip(true, reason);
};
