import { handleRateLimitError as checkRateLimit, RateLimitInfo } from './rateLimit';
import { logger } from '@/utils/logger';

type NotificationHandler = (
  message: string,
  type: 'error' | 'warning' | 'info' | 'success'
) => void;

let notificationHandler: NotificationHandler | null = null;

export function setupErrorHandler(handler: NotificationHandler) {
  notificationHandler = handler;

  window.addEventListener('unhandledrejection', handleUnhandledRejection);

  window.addEventListener('error', handleError);

  return () => {
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    window.removeEventListener('error', handleError);
    if (notificationHandler === handler) {
      notificationHandler = null;
    }
  };
}

async function handleUnhandledRejection(event: PromiseRejectionEvent) {
  const error = event.reason;
  const rateLimitInfo = checkRateLimit(error);

  if (rateLimitInfo) {
    event.preventDefault();
    showNotification(rateLimitInfo);
  }
}

function handleError(event: ErrorEvent) {
  const error = event.error;
  const rateLimitInfo = checkRateLimit(error);

  if (rateLimitInfo) {
    event.preventDefault();
    showNotification(rateLimitInfo);
    return true; // Prevent default error handling
  }

  return false;
}

function showNotification(rateLimitInfo: RateLimitInfo) {
  if (notificationHandler) {
    notificationHandler(rateLimitInfo.message, 'warning');
  } else {
    logger.warn('Rate limited:', rateLimitInfo.message);
  }
}
