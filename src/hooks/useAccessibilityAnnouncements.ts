import { useRef, useCallback, useEffect } from 'react';
import { createLogger } from '@/utils/logger';

const logger = createLogger('AccessibilityAnnouncements');

type AnnouncementPriority = 'polite' | 'assertive';

interface AnnouncementConfig {
  priority?: AnnouncementPriority;
  clearPrevious?: boolean;
  /** Delay before making the announcement (ms) */
  delay?: number;
}

export const useAccessibilityAnnouncements = () => {
  /** Reference to the polite live region */
  const liveRegionRef = useRef<HTMLDivElement>(null);
  /** Reference to the assertive live region */
  const statusRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repopulationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const announce = useCallback((message: string, config: AnnouncementConfig = {}) => {
    const { priority = 'polite', clearPrevious = false, delay = 0 } = config;

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    if (repopulationTimeoutRef.current !== null) {
      clearTimeout(repopulationTimeoutRef.current);
      repopulationTimeoutRef.current = null;
    }

    const makeAnnouncement = () => {
      timeoutRef.current = null;
      const targetRef = priority === 'assertive' ? statusRef : liveRegionRef;

      if (targetRef.current) {
        if (clearPrevious) {
          targetRef.current.textContent = '';
          // Small delay to ensure screen readers notice the change
          repopulationTimeoutRef.current = setTimeout(() => {
            repopulationTimeoutRef.current = null;
            if (targetRef.current) {
              targetRef.current.textContent = message;
            }
          }, 50);
        } else {
          targetRef.current.textContent = message;
        }

        logger.debug('Accessibility announcement made', {
          message,
          priority,
          clearPrevious,
          delay,
        });
      } else {
        logger.warn('Live region not available for announcement', {
          message,
          priority,
          targetRefExists: !!targetRef.current,
        });
      }
    };

    if (delay > 0) {
      timeoutRef.current = setTimeout(makeAnnouncement, delay);
    } else {
      makeAnnouncement();
    }
  }, []);

  const announceSpinStart = useCallback(
    (projectCount: number) => {
      if (projectCount === 0) {
        announce('Cannot spin wheel: No targets are currently in the spin pool.', {
          priority: 'assertive',
          clearPrevious: true,
        });
      } else {
        announce(
          `Spinning wheel to select from ${projectCount} ${
            projectCount === 1 ? 'target' : 'targets'
          }. Please wait for the result.`,
          { priority: 'assertive', clearPrevious: true }
        );
      }
    },
    [announce]
  );

  const announceSpinResult = useCallback(
    (itemTitle: string) => {
      const message = `Spin complete! Selected: ${itemTitle}`;

      announce(message, { priority: 'assertive', clearPrevious: true, delay: 100 });
    },
    [announce]
  );

  /**
   * Announce keyboard navigation instructions
   */
  const announceKeyboardInstructions = useCallback(() => {
    announce(
      'Keyboard navigation: Enter or Space to spin wheel. Arrow keys for information. Home and End for navigation. H for help shortcuts. R to read current state. Escape to exit focus. Tab to navigate between elements.',
      { priority: 'polite' }
    );
  }, [announce]);

  /**
   * Announce touch gesture instructions
   */
  const announceTouchInstructions = useCallback(() => {
    announce('Touch navigation: Tap the spin button to start spinning.', {
      priority: 'polite',
    });
  }, [announce]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      if (repopulationTimeoutRef.current !== null) {
        clearTimeout(repopulationTimeoutRef.current);
        repopulationTimeoutRef.current = null;
      }
    };
  }, []);

  return {
    announce,
    announceSpinStart,
    announceSpinResult,
    announceKeyboardInstructions,
    announceTouchInstructions,
    liveRegionRef,
    statusRef,
  };
};

export const useFocusManagement = () => {
  const removeFocus = useCallback(() => {
    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLElement && typeof activeElement.blur === 'function') {
      try {
        activeElement.blur();
        logger.debug('Focus removed successfully');
      } catch (error) {
        logger.warn('Failed to remove focus', {
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  }, []);

  return {
    removeFocus,
  };
};
