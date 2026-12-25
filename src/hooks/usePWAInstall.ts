import { useState, useEffect, useCallback } from 'react';
import { createLogger } from '@/utils/logger';

const logger = createLogger('PWAInstall');

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

interface ExtendedNavigator extends Navigator {
  standalone?: boolean;
}

interface PWAInstallState {
  isInstallable: boolean;
  isInstalled: boolean;
  isPromptDismissed: boolean;
}

interface PWAInstallActions {
  promptInstall: () => Promise<void>;
}

type PWAInstallHook = PWAInstallState & PWAInstallActions;

const DISMISSAL_KEY = 'pwa-install-dismissed';
const DISMISSAL_DURATION = 7 * 24 * 60 * 60 * 1000; // 7 days in milliseconds

// Safe localStorage wrapper to handle SecurityError exceptions
const safeLocalStorage = {
  getItem: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore errors - dismissal just won't persist
    }
  },
  removeItem: (key: string) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore errors - no functional impact
    }
  },
};

export const usePWAInstall = (): PWAInstallHook => {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isPromptDismissed, setIsPromptDismissed] = useState(false);

  const checkDismissalStatus = useCallback(() => {
    const dismissedTimestamp = safeLocalStorage.getItem(DISMISSAL_KEY);
    if (dismissedTimestamp) {
      const dismissedTime = parseInt(dismissedTimestamp, 10);
      const now = Date.now();
      const isStillDismissed = now - dismissedTime < DISMISSAL_DURATION;

      if (!isStillDismissed) {
        safeLocalStorage.removeItem(DISMISSAL_KEY);
        setIsPromptDismissed(false);
      } else {
        setIsPromptDismissed(true);
      }
    }
  }, []);

  const checkInstallStatus = useCallback(() => {
    const isStandaloneMode = window.matchMedia('(display-mode: standalone)').matches;
    const isInWebAppiOS = (window.navigator as ExtendedNavigator)?.standalone === true;
    const isInstalled = isStandaloneMode || isInWebAppiOS;

    setIsInstalled(isInstalled);
    logger.debug('PWA install status checked', { isInstalled, isStandaloneMode, isInWebAppiOS });
  }, []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;

      setPromptEvent(promptEvent);
      setIsInstallable(true);

      logger.debug('BeforeInstallPrompt event captured', {
        platforms: promptEvent.platforms,
      });
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsInstallable(false);
      setPromptEvent(null);
      logger.info('PWA installed successfully');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    checkDismissalStatus();
    checkInstallStatus();

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [checkDismissalStatus, checkInstallStatus]);

  const dismissPrompt = useCallback(() => {
    const now = Date.now().toString();
    safeLocalStorage.setItem(DISMISSAL_KEY, now);
    setIsPromptDismissed(true);
    logger.debug('Install prompt dismissed');
  }, []);

  const promptInstall = useCallback(async (): Promise<void> => {
    if (!promptEvent) {
      logger.warn('No install prompt event available');
      return;
    }

    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;

      logger.debug('Install prompt result', { outcome });

      if (outcome === 'dismissed') {
        dismissPrompt();
      }

      // Clear the prompt event as it can only be used once
      setPromptEvent(null);
    } catch (error) {
      logger.error('Error showing install prompt', error);
    }
  }, [promptEvent, dismissPrompt]);

  return {
    isInstallable,
    isInstalled,
    isPromptDismissed,
    promptInstall,
  };
};
