import { IMAGE_MAX_FILE_SIZE_BYTES, isSupportedImageMime } from './imagePolicy';

export const pickerWindowMs = 15 * 60 * 1000;
const sessions = 'https://photospicker.googleapis.com/v1/sessions';
const pickerScope = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';

const emailScope = 'https://www.googleapis.com/auth/userinfo.email';

export type PhotosConnection = { token: string; email: string; expiresAt: number };

type OAuth = {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    include_granted_scopes: boolean;
    prompt: string;
    callback: (response: { access_token?: string; scope?: string; expires_in?: number }) => void;
    error_callback: () => void;
  }): { requestAccessToken(): void };
};

function identity() {
  return (window as Window & { google?: { accounts?: { oauth2?: OAuth } } }).google?.accounts
    ?.oauth2;
}

let loading: Promise<void> | undefined;

export function loadIdentity() {
  if (identity()) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      loading = undefined;
      reject(new Error());
    };
    const timer = setTimeout(fail, 15000);
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => {
      clearTimeout(timer);
      if (identity()) resolve();
      else fail();
    };
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

export async function authorize(clientId: string, signal: AbortSignal): Promise<PhotosConnection> {
  const { token, expiresAt } = await new Promise<Pick<PhotosConnection, 'token' | 'expiresAt'>>(
    (resolve, reject) => {
      const oauth = identity();
      if (!oauth) return reject(new Error());
      oauth
        .initTokenClient({
          client_id: clientId,
          scope: 'openid email ' + pickerScope,
          prompt: 'select_account',
          include_granted_scopes: false,
          callback: response => {
            const granted = new Set(response.scope?.split(' '));
            const lifetime = Number(response.expires_in);
            if (
              response.access_token &&
              granted.has(pickerScope) &&
              (granted.has(emailScope) || granted.has('email')) &&
              Number.isFinite(lifetime) &&
              lifetime > 30
            ) {
              resolve({
                token: response.access_token,
                expiresAt: Date.now() + (Math.min(lifetime, 3600) - 30) * 1000,
              });
            } else reject(new Error());
          },
          error_callback: () => reject(new Error()),
        })
        .requestAccessToken();
    }
  );
  signal.throwIfAborted();
  const result = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: 'Bearer ' + token },
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!result.ok) throw new Error();
  const { email, email_verified } = await result.json();
  if (typeof email !== 'string' || !email || email_verified !== true) throw new Error();
  return { token, email, expiresAt };
}

type Session = {
  id: string;
  pickerUri: string;
  pollingConfig?: { timeoutIn?: string; pollInterval?: string };
  expireTime?: string;
  mediaItemsSet?: boolean;
};

function duration(value: string | undefined, fallback: number) {
  return value && /^\d+(\.\d+)?s$/.test(value) ? Number.parseFloat(value) * 1000 : fallback;
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const cancel = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

export class PhotoError extends Error {}
export class PhotosAccessExpired extends PhotoError {}

export async function pickPhoto(
  token: string,
  signal: AbortSignal,
  ready: (url: string) => void,
  progress?: (count: number) => void
) {
  return (await pickPhotos(token, signal, ready, 1, progress)).photos[0];
}

export async function pickPhotos(
  token: string,
  signal: AbortSignal,
  ready: (url: string) => void,
  limit: number,
  progress?: (count: number) => void
) {
  const headers = { Authorization: 'Bearer ' + token };
  const options = {
    headers,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  } as const;
  const request = async (url: string, init?: RequestInit) => {
    const response = await fetch(url, {
      ...options,
      ...init,
      signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
    });
    if (limit > 1 && url === '/api/google-photo' && [415, 502].includes(response.status))
      return response;
    if (response.status === 429)
      throw new PhotoError('Too many requests. Wait a minute and try again.');
    if (response.status === 401)
      throw new PhotosAccessExpired('Google Photos access expired. Please reconnect.');
    if ([404, 410].includes(response.status))
      throw new PhotoError('Google Photos expired. Please try again.');
    if (response.status === 415)
      throw new PhotoError('Choose a supported photo instead of a video or another file.');
    if (!response.ok) throw new Error();
    return response;
  };
  signal.throwIfAborted();
  const created = await request(sessions, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ pickingConfig: { maxItemCount: String(limit) } }),
  });
  let session: Session = await created.json();
  if (!session.id) throw new Error();
  const url = sessions + '/' + encodeURIComponent(session.id);
  const sessionId = session.id;
  try {
    const picker = new URL(session.pickerUri);
    if (picker.origin !== 'https://photos.google.com') throw new Error();
    picker.pathname += '/autoclose';
    ready(picker.href);
    let deadline = Date.now() + pickerWindowMs;
    while (!session.mediaItemsSet) {
      const config = session.pollingConfig;
      deadline = Math.min(
        deadline,
        Date.now() + duration(config?.timeoutIn, pickerWindowMs),
        Date.parse(session.expireTime ?? '') || Infinity
      );
      const interval = Math.max(1000, duration(config?.pollInterval, 5000));
      await wait(Math.min(interval, deadline - Date.now()), signal);
      if (Date.now() >= deadline)
        throw new PhotoError('Google Photos timed out. Please try again.');
      session = await (await request(url)).json();
    }
    const photos: File[] = [];
    const skipped: string[] = [];
    let page: string | null = null;
    let expired = false;
    let position = 0;
    do {
      signal.throwIfAborted();
      if (++position > limit) throw new PhotoError(`Choose up to ${limit} photos.`);
      progress?.(position);
      const relayHeaders = new Headers({ ...headers, 'X-Picker-Session': sessionId });
      if (limit > 1) relayHeaders.set('X-Picker-Batch', '1');
      if (page) relayHeaders.set('X-Picker-Page', page);
      page = null;
      let itemReceived = false;
      try {
        const download = () =>
          request('/api/google-photo', {
            mode: 'same-origin',
            referrerPolicy: 'origin',
            method: 'POST',
            headers: relayHeaders,
          });
        let response = await download();
        if (response.status === 502 && !response.headers.has('X-Picker-Page')) {
          signal.throwIfAborted();
          response = await download();
        }
        page = response.headers.get('X-Picker-Page');
        itemReceived = response.status !== 502;
        if (response.status === 415) throw new PhotoError('Unsupported photo or video.');
        if (!response.ok) throw new Error();
        const blob = await response.blob();
        if (
          !blob.size ||
          blob.size > IMAGE_MAX_FILE_SIZE_BYTES ||
          !isSupportedImageMime(blob.type)
        ) {
          throw new PhotoError('This photo can’t be used. Choose another photo.');
        }
        const name = limit === 1 ? 'google-photo' : `google-photo-${position}`;
        photos.push(
          new File([blob], name + '.' + blob.type.slice(6), {
            type: blob.type,
            lastModified:
              limit === 1 ? undefined : Date.parse(response.headers.get('X-Photo-Time') ?? '') || 0,
          })
        );
      } catch (error) {
        signal.throwIfAborted();
        if (!page && !photos.length) throw error;
        if (!page && !itemReceived) {
          expired = error instanceof PhotosAccessExpired;
          const advice = error instanceof PhotoError ? error.message : 'Please try again.';
          skipped.push(`Couldn’t download the rest of your selection. ${advice}`);
          break;
        }
        const reason = error instanceof PhotoError ? error.message : 'Download failed.';
        skipped.push(`Google Photos item ${position}: ${reason}`);
      }
    } while (page);
    return { photos, skipped, expired };
  } finally {
    void fetch(url, { ...options, method: 'DELETE', keepalive: true }).catch(() => {});
  }
}
