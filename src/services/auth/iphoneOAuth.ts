import type PocketBase from 'pocketbase';
import { withSignInTimeout } from './signInTimeout';
import type { OAuthProvider } from './types';

const origin = 'https://data.organizedglitter.app';
const redirect = origin + '/api/oauth2-redirect';

type AuthenticationSheet = { postMessage(url: string): Promise<string | null> };

export function iphoneSheet() {
  if (
    import.meta.env.MODE !== 'capacitor' ||
    import.meta.env.VITE_APP_VERSION !== 'capacitor-dev' ||
    import.meta.env.VITE_POCKETBASE_URL !== origin
  )
    return;
  return (
    window as Window & { webkit?: { messageHandlers?: { glitterLogin?: AuthenticationSheet } } }
  ).webkit?.messageHandlers?.glitterLogin;
}

export function callbackCode(callback: string, state: string, provider: OAuthProvider) {
  const url = new URL(callback);
  const params = url.searchParams;
  if (
    url.origin !== origin ||
    url.pathname !== '/api/oauth2-redirect' ||
    url.username ||
    url.password ||
    url.hash ||
    !state ||
    params.getAll('state').length !== 1 ||
    params.get('state') !== state ||
    (provider === 'discord' &&
      (params.getAll('iss').length !== 1 || params.get('iss') !== 'https://discord.com'))
  ) {
    throw new Error('Invalid sign-in callback');
  }
  if (params.has('error')) throw new Error('Sign-in cancelled');
  const codes = params.getAll('code');
  if (codes.length !== 1 || !codes[0]) throw new Error('Invalid sign-in code');
  return codes[0];
}

export async function signInOnIPhone(
  client: PocketBase,
  provider: OAuthProvider,
  sheet: AuthenticationSheet
) {
  const users = client.collection('users');
  const methods = await withSignInTimeout(signal =>
    users.listAuthMethods({ signal, requestKey: null })
  );
  const providers = methods.oauth2?.providers;
  const info = Array.isArray(providers)
    ? providers.find(
        entry => typeof entry?.name === 'string' && entry.name.toLowerCase() === provider
      )
    : undefined;
  if (
    (provider !== 'discord' && provider !== 'google') ||
    !info?.state ||
    !info.codeVerifier ||
    !info.codeChallenge ||
    info.codeChallengeMethod !== 'S256' ||
    client.baseURL !== origin
  )
    throw new Error('Provider unavailable');
  const url = new URL(info.authURL);
  url.searchParams.set('state', info.state);
  url.searchParams.set('redirect_uri', redirect);
  const callback = await withSignInTimeout(
    () => sheet.postMessage(url.href),
    5 * 60_000,
    'Sign-in timed out'
  );
  if (!callback) throw new Error('Sign-in cancelled');
  return users.authWithOAuth2Code(
    provider,
    callbackCode(callback, info.state, provider),
    info.codeVerifier,
    redirect
  );
}
