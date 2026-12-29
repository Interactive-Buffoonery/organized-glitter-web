import { collectionKeys, isBetaOrigin, type betaKeys } from './betaSite';

export function betaFeature(key: (typeof betaKeys)[number]): boolean {
  if (!import.meta.env.OG_BETA_FEATURES) return false;
  const site = globalThis.location;
  if (!site) return false;
  if (collectionKeys.some(feature => feature === key)) {
    if (!import.meta.env.OG_BETA_FEATURES.split(',').includes(key)) return false;
    const backend = import.meta.env.VITE_POCKETBASE_URL || 'http://localhost:8090';
    const devBackend = backend === 'https://ogdev.serabi.dev';
    const loopback = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host);
    if (loopback(site.hostname) && ['http:', 'https:'].includes(site.protocol))
      return devBackend || loopback(new URL(backend).hostname);
    if (backend === 'https://data.organizedglitter.app')
      return import.meta.env.OG_BETA_SITE === 'true' && isBetaOrigin(site.origin);
    if (!devBackend) return false;
    if (import.meta.env.MODE === 'capacitor')
      return (
        import.meta.env.VITE_APP_VERSION === 'capacitor-dev' &&
        site.protocol === 'capacitor:' &&
        site.hostname === 'localhost'
      );
    return (
      site.origin === import.meta.env.VITE_APP_URL &&
      import.meta.env.OG_COLLECTIONS_PREVIEW === 'true'
    );
  }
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
