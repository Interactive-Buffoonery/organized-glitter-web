import { IMAGE_MAX_FILE_SIZE_BYTES, isSupportedImageMime } from './imagePolicy';

const sessions = 'https://photospicker.googleapis.com/v1/sessions';
const scope = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';

type OAuth = {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    include_granted_scopes: boolean;
    callback: (response: { access_token?: string; scope?: string }) => void;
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

export function authorize(clientId: string) {
  return new Promise<string>((resolve, reject) => {
    const oauth = identity();
    if (!oauth) return reject(new Error());
    oauth
      .initTokenClient({
        client_id: clientId,
        scope,
        include_granted_scopes: false,
        callback: response => {
          if (response.access_token && response.scope?.split(' ').includes(scope)) {
            resolve(response.access_token);
          } else reject(new Error());
        },
        error_callback: () => reject(new Error()),
      })
      .requestAccessToken();
  });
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

export async function pickPhoto(token: string, signal: AbortSignal, ready: (url: string) => void) {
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
    if ([401, 404, 410].includes(response.status))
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
    body: JSON.stringify({ pickingConfig: { maxItemCount: '1' } }),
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
    let deadline = Date.now() + 15 * 60 * 1000;
    while (!session.mediaItemsSet) {
      const config = session.pollingConfig;
      deadline = Math.min(
        deadline,
        Date.now() + duration(config?.timeoutIn, 900000),
        Date.parse(session.expireTime ?? '') || Infinity
      );
      const interval = Math.max(1000, duration(config?.pollInterval, 5000));
      await wait(Math.min(interval, deadline - Date.now()), signal);
      if (Date.now() >= deadline)
        throw new PhotoError('Google Photos timed out. Please try again.');
      session = await (await request(url)).json();
    }
    const response = await request('/api/google-photo', {
      mode: 'same-origin',
      referrerPolicy: 'origin',
      method: 'POST',
      headers: { ...headers, 'X-Picker-Session': sessionId },
    });
    const blob = await response.blob();
    if (!blob.size || blob.size > IMAGE_MAX_FILE_SIZE_BYTES || !isSupportedImageMime(blob.type)) {
      throw new PhotoError('This photo can’t be used. Choose another photo.');
    }
    return new File([blob], 'google-photo.' + blob.type.slice(6), { type: blob.type });
  } finally {
    void fetch(url, { ...options, method: 'DELETE', keepalive: true }).catch(() => {});
  }
}
