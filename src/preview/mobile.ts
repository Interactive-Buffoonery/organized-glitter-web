import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

export const mobile = import.meta.env.MODE === 'capacitor';

type PreviewWindow = Window & {
  refreshLibrary?: () => Promise<void>;
  webkit?: { messageHandlers?: { previewFeedback?: { postMessage(value: string): void } } };
};

export const hapticsKey = 'og.device.haptics';

export function hapticsEnabled() {
  try {
    return localStorage.getItem(hapticsKey) !== 'off';
  } catch {
    return false;
  }
}

export function feedback(kind: 'selection' | 'success') {
  if (mobile && hapticsEnabled())
    (window as PreviewWindow).webkit?.messageHandlers?.previewFeedback?.postMessage(kind);
}

export function usePreviewRefresh() {
  const client = useQueryClient();
  useEffect(() => {
    if (!mobile) return;
    const host = window as PreviewWindow;
    host.refreshLibrary = async () => {
      if (document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"]')) return;
      // Replaces requests already running, such as one that only adds a page to a list.
      await client.refetchQueries({ type: 'active' });
    };
    return () => {
      delete host.refreshLibrary;
    };
  }, [client]);
}
