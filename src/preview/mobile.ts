import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

export const mobile = import.meta.env.MODE === 'capacitor';

type PreviewWindow = Window & {
  refreshLibrary?: () => Promise<void>;
  webkit?: { messageHandlers?: { previewFeedback?: { postMessage(value: string): void } } };
};

export function feedback(kind: 'selection' | 'success') {
  if (mobile) (window as PreviewWindow).webkit?.messageHandlers?.previewFeedback?.postMessage(kind);
}

export function usePreviewRefresh() {
  const client = useQueryClient();
  useEffect(() => {
    if (!mobile) return;
    const host = window as PreviewWindow;
    host.refreshLibrary = async () => {
      if (document.querySelector('[role="dialog"],[role="alertdialog"]')) return;
      await client.refetchQueries({ type: 'active' }, { cancelRefetch: false });
    };
    return () => {
      delete host.refreshLibrary;
    };
  }, [client]);
}
