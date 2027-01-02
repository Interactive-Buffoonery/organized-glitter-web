/**
 * Escape-hatch for capturing PostHog events outside the React tree.
 *
 * Use this ONLY from:
 *  - Class-based error boundaries (componentDidCatch)
 *  - Global window error / unhandledrejection handlers
 *  - Other non-hook code that cannot call usePostHog()
 *
 * For anything inside a functional component, prefer `usePostHog()` from
 * `@posthog/react` instead.
 */

import posthog from 'posthog-js';
import type { AnalyticsEvent } from '@/services/analytics-events';
import { classifyExternalError } from '@/utils/error/exceptionContext';
import { inspectException, safeException } from '@/utils/error/safeException';

type AnalyticsEventName = (typeof AnalyticsEvent)[keyof typeof AnalyticsEvent];

/**
 * Fire-and-forget event capture.
 * The SDK starts with an empty token and logs an error if called before initialization.
 * Lifecycle captures must wait for the provider to be ready.
 */
export function capture(event: AnalyticsEventName, properties?: Record<string, unknown>): void {
  try {
    if (posthog.config?.token === '') return;
    posthog.capture(event, properties);
  } catch {
    // A reporting failure must never turn a successful save into a failed write.
  }
}

/**
 * Fire-and-forget exception capture.
 * Uses PostHog's structured exception API so stack frames, message, and type are included.
 *
 * Enrichment happens here, the single chokepoint:
 *  - inputs are replaced with bounded, redacted Errors
 *  - the error is classified as likely-external (extension/cross-origin) noise
 *  - caller `properties` are merged LAST so an explicit `$exception_source`,
 *    `route`, etc. from the call site always win.
 */
export function captureException(error: unknown, properties?: Record<string, unknown>): void {
  const normalized = safeException(error);
  const classification = classifyExternalError(inspectException(error));

  const mergedProps: Record<string, unknown> = {
    ...classification,
    ...normalized.properties,
    ...properties,
  };

  try {
    posthog.captureException(normalized.error, mergedProps);
  } catch {
    // Preserve the original error and let the caller recover.
  }
}
