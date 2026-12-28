import { useEffect, useRef } from 'react';
import posthog from 'posthog-js';
import { capture } from '@/services/analytics-escape-hatch';
import { AnalyticsEvent } from '@/services/analytics-events';

export function useDashboardPerformance(isLoading: boolean): void {
  const mountTime = useRef(performance.now());
  const hasFired = useRef(false);

  useEffect(() => {
    if (isLoading || hasFired.current) return;
    hasFired.current = true;
    if (!posthog.config.token) return;

    const durationMs = Math.round(performance.now() - mountTime.current);
    capture(AnalyticsEvent.DASHBOARD_LOADED, { duration_ms: durationMs });
  }, [isLoading]);
}
