import type { PhotosConnection } from '@/utils/image/googlePhotos';
import { googlePhotosClientId } from '@/lib/betaSite';
import { createContext, useContext, useSyncExternalStore } from 'react';
import { AuthContext } from '@/contexts/AuthContext';
import { POCKETBASE_URL } from '@/lib/pocketbaseConfig';
import { notifyError } from '@/lib/notifications';

const changed = 'google-photos-preference';

function subscribe(refresh: () => void) {
  window.addEventListener(changed, refresh);
  window.addEventListener('storage', refresh);
  return () => {
    window.removeEventListener(changed, refresh);
    window.removeEventListener('storage', refresh);
  };
}

function read(key: string | null) {
  try {
    return !!key && localStorage.getItem(key) === 'on';
  } catch {
    return false;
  }
}

export function useGooglePhotosPreference() {
  const clientId = window.organizedGlitter?.desktop ? '' : googlePhotosClientId(import.meta.env);
  const userId = useContext(AuthContext)?.user?.id;
  const key =
    clientId && userId ? `google-photos:${encodeURIComponent(POCKETBASE_URL)}:${userId}` : null;
  const enabled = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => false
  );

  function setEnabled(value: boolean) {
    if (!key) return;
    try {
      if (value) localStorage.setItem(key, 'on');
      else localStorage.removeItem(key);
      window.dispatchEvent(new Event(changed));
      return true;
    } catch {
      notifyError('Couldn’t save your Google Photos preference in this browser.');
    }
  }

  return { clientId, enabled, setEnabled, key };
}

export type GooglePhotosAccount = {
  key: string;
  enabled: boolean;
  clientId: string;
  connection: PhotosConnection | null;
  connect: (value: PhotosConnection) => void;
  disconnect: () => void;
  expire: (value: PhotosConnection) => void;
};

export const GooglePhotosConnectionContext = createContext<GooglePhotosAccount | null>(null);

export function useGooglePhotosConnection() {
  return useContext(GooglePhotosConnectionContext);
}
