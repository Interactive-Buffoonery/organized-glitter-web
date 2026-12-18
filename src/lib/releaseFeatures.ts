import { isBetaOrigin, type betaKeys } from './betaSite';

export function betaFeature(key: (typeof betaKeys)[number]): boolean {
  if (!import.meta.env.OG_BETA_FEATURES) return false;
  const site = globalThis.location;
  if (!site) return false;
  if (import.meta.env.MODE === 'capacitor') {
    return (
      import.meta.env.VITE_APP_VERSION === 'capacitor-dev' &&
      site.protocol === 'capacitor:' &&
      site.hostname === 'localhost' &&
      (key === 'og-kit-details' || key === 'og-kit-time') &&
      import.meta.env.OG_BETA_FEATURES.split(',').includes(key)
    );
  }
  const local = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(site.hostname);
  if (!local && (import.meta.env.OG_BETA_SITE !== 'true' || !isBetaOrigin(site.origin)))
    return false;
  return (import.meta.env.OG_BETA_FEATURES ?? '').split(',').includes(key);
}
