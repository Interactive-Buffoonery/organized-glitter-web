import { useEffect, useRef } from 'react';
import { logger } from '@/utils/logger';

interface PerformanceMetrics {
  pageLoadTime: number;
  firstMeaningfulPaint: number;
  componentMountTime: number;
}

interface UsePerformanceMonitoringOptions {
  enabled?: boolean;
  componentName?: string;
}

export function usePerformanceMonitoring(options: UsePerformanceMonitoringOptions = {}) {
  const { enabled = import.meta.env.DEV, componentName = 'Unknown' } = options;

  const startTimeRef = useRef<number>(0);
  const mountTimeRef = useRef<number | null>(null);
  const metricsRef = useRef<Partial<PerformanceMetrics>>({});

  useEffect(() => {
    if (!enabled || typeof performance === 'undefined') return;

    if (startTimeRef.current === 0) {
      startTimeRef.current = performance.now();
    }

    mountTimeRef.current = performance.now();
    const componentMountTime = mountTimeRef.current - startTimeRef.current;

    metricsRef.current.componentMountTime = componentMountTime;

    if (import.meta.env.DEV) {
      logger.log(`[Performance] ${componentName} mounted in ${componentMountTime.toFixed(2)}ms`);
    }
  }, [enabled, componentName]);

  useEffect(() => {
    if (!enabled || typeof performance === 'undefined') return;

    const trackPageLoad = () => {
      const pageLoadTime = performance.now() - startTimeRef.current;
      metricsRef.current.pageLoadTime = pageLoadTime;

      if (performance.getEntriesByType) {
        const navigation = performance.getEntriesByType(
          'navigation'
        )[0] as PerformanceNavigationTiming;
        if (navigation?.loadEventStart && navigation?.fetchStart) {
          const firstMeaningfulPaint = navigation.loadEventStart - navigation.fetchStart;
          metricsRef.current.firstMeaningfulPaint = firstMeaningfulPaint;
        }
      }

      if (import.meta.env.DEV) {
        logger.log(
          `[Performance] ${componentName} page load completed in ${pageLoadTime.toFixed(2)}ms`
        );
      }
    };

    if (typeof document !== 'undefined') {
      if (document.readyState === 'complete') {
        trackPageLoad();
      } else if (typeof window !== 'undefined') {
        window.addEventListener('load', trackPageLoad);
        return () => window.removeEventListener('load', trackPageLoad);
      }
    }
  }, [enabled, componentName]);

  const getMetrics = (): Partial<PerformanceMetrics> => {
    return { ...metricsRef.current };
  };

  const logPerformanceReport = () => {
    if (!enabled || !import.meta.env.DEV) return;

    const metrics = getMetrics();
    logger.group(`[Performance Report] ${componentName}`);
    logger.table(metrics);

    if (metrics.pageLoadTime && metrics.pageLoadTime > 3000) {
      logger.warn('Page load time > 3s - consider further optimizations');
    } else if (metrics.pageLoadTime && metrics.pageLoadTime < 1000) {
      logger.log('✅ Excellent page load performance');
    }

    logger.groupEnd();
  };

  return {
    logPerformanceReport,
  };
}
