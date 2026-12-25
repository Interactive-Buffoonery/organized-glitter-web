import { notify } from '@/lib/notifications';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';

import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePostHog } from '@posthog/react';

import { createLogger } from '@/utils/logger';
import { AnalyticsEvent } from '@/services/analytics-events';
import type { ProjectDTO } from '@/services/types';

const logger = createLogger('useNavigateToProject');

export interface NavigationContext {
  timestamp: number;
  preservationContext?: {
    scrollPosition?: number;
    timestamp?: number;
    editedProjectId?: string;
    isEditNavigation?: boolean;
    preEditPosition?: {
      index: number;
      page: number;
      totalItems: number;
    };
  };
  currentPage?: number;
}

export interface NavigationResult {
  success: boolean;
  error?: string;
  projectId?: string;
}

interface NavigateToProjectOptions {
  replace?: boolean;
  projectData?: ProjectDTO | Partial<ProjectDTO>;
  successMessage?: string;
  showLoadingFeedback?: boolean;
  analytics?: {
    fromSort?: string;
    fromStatus?: string;
    position?: number;
  };
  fromLibrary?: boolean;
}

export const useNavigateToProject = () => {
  const navigate = useNavigate();
  const posthog = usePostHog();

  return useCallback(
    (projectId: string, options: NavigateToProjectOptions = {}): NavigationResult => {
      const {
        replace = false,
        projectData,
        successMessage,
        showLoadingFeedback,
        analytics,
        fromLibrary,
      } = options;

      const sessionIdentity = captureSessionIdentity();

      try {
        logger.debug('🧭 Navigating to project', {
          projectId,
          replace,
          hasProjectData: !!projectData,
          hasSuccessMessage: !!successMessage,
          showLoadingFeedback,
          analytics,
        });

        // Show success message if provided
        if (successMessage) {
          logger.info('📢 Showing success message:', successMessage);
          notify({ kind: 'success', title: 'Project ready', description: successMessage });
        }

        if (analytics) {
          posthog.capture(AnalyticsEvent.DASHBOARD_PROJECT_OPENED, {
            from_sort: analytics.fromSort,
            from_status: analytics.fromStatus,
            position: analytics.position,
          });
        }

        const navigationState = {
          fromNavigation: true,
          projectId,
          projectData,
          timestamp: Date.now(),
          from: fromLibrary ? 'library' : undefined,
        };

        // Perform navigation with optimistic state
        logger.debug('🚀 Executing navigation to project detail', {
          path: `/projects/${projectId}`,
          replace,
          hasOptimisticData: !!projectData,
          currentLocation: window.location.pathname,
        });

        const beforeNavigation = {
          currentUrl: window.location.href,
          currentPathname: window.location.pathname,
          targetPath: `/projects/${projectId}`,
          timestamp: Date.now(),
        };

        logger.debug('Navigation context before execute:', beforeNavigation);

        // Force navigation by using window.location if replace is true and we're coming from /projects/new
        if (replace && window.location.pathname === '/projects/new') {
          logger.debug('🔄 Using window.location.replace for reliable navigation from form');
          window.location.replace(`/projects/${projectId}`);
          // Return immediately since window.location.replace will reload the page
          return {
            success: true,
            projectId,
          };
        } else {
          logger.debug('🧭 Using React Router navigate function');
          navigate(`/projects/${projectId}`, {
            replace,
            state: navigationState,
          });
        }

        if (fromLibrary) return { success: true, projectId };

        setTimeout(() => {
          if (!isCurrentSessionIdentity(sessionIdentity)) return;
          const afterNavigation = {
            currentUrl: window.location.href,
            currentPathname: window.location.pathname,
            expectedPath: `/projects/${projectId}`,
            navigationSuccess: window.location.pathname === `/projects/${projectId}`,
            timestamp: Date.now(),
          };

          logger.debug('Navigation verification:', afterNavigation);

          if (!afterNavigation.navigationSuccess) {
            logger.error('❌ Navigation verification failed - URL did not change as expected', {
              expected: `/projects/${projectId}`,
              actual: window.location.pathname,
              beforeNavigation,
              afterNavigation,
              userAgent: navigator.userAgent,
              browserInfo: {
                cookieEnabled: navigator.cookieEnabled,
                onLine: navigator.onLine,
                language: navigator.language,
              },
            });

            logger.debug('Attempting fallback navigation via window.location');
            try {
              window.location.href = `/projects/${projectId}`;
            } catch (fallbackError) {
              logger.error('❌ Fallback navigation failed:', fallbackError);
            }
          } else {
            logger.info('✅ Navigation verification successful - URL changed as expected');
          }
        }, 150); // Slightly longer delay for verification

        logger.info('✅ Navigation executed successfully', {
          projectId,
          path: `/projects/${projectId}`,
        });

        return {
          success: true,
          projectId,
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown navigation error';
        logger.error('❌ Navigation failed:', { projectId, error: errorMessage });

        notify({
          kind: 'error',
          title: 'Navigation error',
          description: 'Unable to navigate to project. Please try again.',
        });

        return {
          success: false,
          error: errorMessage,
          projectId,
        };
      }
    },
    [navigate, posthog]
  );
};
