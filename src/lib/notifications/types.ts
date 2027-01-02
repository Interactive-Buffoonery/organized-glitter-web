export type NotificationKind = 'success' | 'warning' | 'error' | 'info';

export interface NotificationAction {
  label: string;
  onClick: () => void;
}

export interface AppNotification {
  id?: string;
  kind: NotificationKind;
  title: string;
  description?: string;
  durationMs?: number;
  action?: NotificationAction;
  position?: 'top-right' | 'bottom-center';
  className?: string;
}
