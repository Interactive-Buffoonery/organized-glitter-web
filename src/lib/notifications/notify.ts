import { toast } from 'sonner';
import type { AppNotification, NotificationKind } from './types';

const DEFAULT_DURATION_MS: Record<NotificationKind, number> = {
  success: 4000,
  warning: 5000,
  error: 6000,
  info: 4000,
};

export function dismissNotification(id: string): void {
  toast.dismiss(id);
}

export function notify(notification: AppNotification): void {
  const duration = notification.durationMs ?? DEFAULT_DURATION_MS[notification.kind];
  const options = {
    ...(notification.id && { id: notification.id }),
    ...(notification.className && { className: notification.className }),
    description: notification.description,
    duration,
    action: notification.action,
    position: notification.position,
    closeButton: !notification.action,
  };

  switch (notification.kind) {
    case 'success':
      toast.success(notification.title, options);
      return;
    case 'warning':
      toast.warning(notification.title, options);
      return;
    case 'error':
      toast.error(notification.title, options);
      return;
    case 'info':
    default:
      toast(notification.title, options);
  }
}

export function notifySuccess(title: string, description?: string, durationMs?: number): void {
  notify({
    kind: 'success',
    title,
    description,
    durationMs,
  });
}

export function notifyWarning(title: string, description?: string, durationMs?: number): void {
  notify({
    kind: 'warning',
    title,
    description,
    durationMs,
  });
}

export function notifyError(title: string, description?: string, durationMs?: number): void {
  notify({
    kind: 'error',
    title,
    description,
    durationMs,
  });
}

export function notifyInfo(title: string, description?: string, durationMs?: number): void {
  notify({
    kind: 'info',
    title,
    description,
    durationMs,
  });
}

export function notifyStatusChanged(statusLabel: string, undo?: () => void, pageId?: string): void {
  notify({
    id: pageId ? `coloring-page-status-${pageId}` : undefined,
    kind: 'info',
    title: `Status set to ${statusLabel}`,
    action: undo ? { label: 'Undo', onClick: undo } : undefined,
    position: 'bottom-center',
  });
}
