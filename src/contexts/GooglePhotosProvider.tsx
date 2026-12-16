import { useEffect, useState, type ReactNode } from 'react';
import {
  GooglePhotosConnectionContext,
  useGooglePhotosPreference,
} from '@/hooks/useGooglePhotosPreference';
import type { PhotosConnection } from '@/utils/image/googlePhotos';

export function GooglePhotosProvider({ children }: { children: ReactNode }) {
  const { key, clientId, enabled, setEnabled } = useGooglePhotosPreference();
  const [session, setSession] = useState<{ key: string; value: PhotosConnection } | null>(null);
  const connection = enabled && session && session.key === key ? session.value : null;
  useEffect(() => {
    if (!connection) {
      setSession(null);
      return;
    }
    const remaining = () => connection.expiresAt - Date.now();
    const clear = () => setSession(current => (current?.value === connection ? null : current));
    const check = () => {
      if (remaining() <= 0) clear();
    };
    const timer = window.setTimeout(clear, remaining());
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [connection]);

  function connect(value: PhotosConnection) {
    if (key && (enabled || setEnabled(true))) setSession({ key, value });
  }
  function disconnect() {
    setSession(null);
    setEnabled(false);
  }
  function expire(value: PhotosConnection) {
    setSession(current => (current?.value === value ? null : current));
  }
  return (
    <GooglePhotosConnectionContext.Provider
      value={key ? { key, clientId, enabled, connection, connect, disconnect, expire } : null}
    >
      {children}
    </GooglePhotosConnectionContext.Provider>
  );
}
