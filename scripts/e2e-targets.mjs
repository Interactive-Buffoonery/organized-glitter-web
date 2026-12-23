export const devBackend = 'https://ogdev.serabi.dev';

const loopback = url => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

function origin(value, key) {
  try {
    const url = new URL(value);
    if (
      ['http:', 'https:'].includes(url.protocol) &&
      [url.origin, url.origin + '/'].includes(value)
    )
      return url;
  } catch {
    // Never echo credentials from a malformed URL.
  }
  throw new Error(`${key} must be a clean HTTP(S) origin`);
}

export function branchPreview(value) {
  if (!value) return false;
  if (value === 'https://organized-glitter-collections.space.fast') return true;
  const { hostname } = new URL(value);
  return (
    /^[a-z0-9-]+\.view\.fast$/.test(hostname) &&
    !/^organized-glitter(-dev)?(--v\d+)?\.view\.fast$/.test(hostname)
  );
}

export function previewOverrides(appUrl) {
  if (!branchPreview(appUrl)) return undefined;
  return { VITE_POCKETBASE_URL: devBackend, VITE_DEPLOYMENT_ENVIRONMENT: 'preview' };
}

export function testBackend(value = devBackend, localOnly = false) {
  const url = origin(value, 'VITE_POCKETBASE_URL');
  if (loopback(url) || (!localOnly && url.origin === devBackend)) return url.origin;
  throw new Error('VITE_POCKETBASE_URL must target an allowed test database');
}

export function checkApp(value, hosted) {
  const url = origin(value, 'E2E_APP_URL');
  if (
    hosted
      ? url.hostname.startsWith('organized-glitter-') &&
        url.protocol === 'https:' &&
        !url.port &&
        branchPreview(value)
      : loopback(url)
  )
    return url.origin;
  throw new Error('E2E_APP_URL must target a local app or a dedicated Spacefast branch preview');
}

export function allowRequest(value, app) {
  const url = new URL(value);
  return url.origin === devBackend || (url.origin === app && !url.pathname.startsWith('/api/'));
}

export async function guardPreview(context, app) {
  await context.route('**/*', route =>
    allowRequest(route.request().url(), app) ? route.continue() : route.abort('blockedbyclient')
  );
}
