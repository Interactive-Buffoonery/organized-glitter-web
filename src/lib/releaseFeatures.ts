import { isBetaOrigin, type betaKeys } from './betaSite';

export function betaFeature(key: (typeof betaKeys)[number]): boolean {
  if (!import.meta.env.OG_BETA_FEATURES) return false;
  const site = globalThis.location;
  if (!site) return false;
  const local = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(site.hostname);
  if (!local && (import.meta.env.OG_BETA_SITE !== 'true' || !isBetaOrigin(site.origin)))
    return false;
  return (import.meta.env.OG_BETA_FEATURES ?? '').split(',').includes(key);
}
