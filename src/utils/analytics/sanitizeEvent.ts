import type { CaptureResult } from 'posthog-js';
import { AnalyticsEvent } from '@/services/analytics-events';
import { sanitizeAnalyticsPath } from './sanitizePath';

export const EXCEPTION_EVENT = '$exception';

const allowedEvents = new Set<string>([
  ...Object.values(AnalyticsEvent),
  EXCEPTION_EVENT,
  '$identify',
  '$set',
]);

const mutationContext = ['operation', 'surface', 'reference_kind'];
const eventPropertyAllowlists: Partial<Record<string, ReadonlySet<string>>> = {
  [AnalyticsEvent.API_REQUEST_FAILED]: new Set([
    'status',
    'method',
    'route_label',
    'has_field_errors',
  ]),
  [AnalyticsEvent.NOTES_LOAD_RESULT]: new Set(['surface', 'outcome']),
  [AnalyticsEvent.MUTATION_FAILED]: new Set(['mutation_label', 'error_type', 'status']),
  [AnalyticsEvent.MUTATION_SUCCEEDED]: new Set(['mutation_label', ...mutationContext]),
  [AnalyticsEvent.IMPORT_STARTED]: new Set(['surface', 'source']),
  [AnalyticsEvent.PHOTO_PREPARATION_FAILED]: new Set(['surface', 'partial']),
};

const mutationFailureContext = new Set([...mutationContext, 'reason']);

const isSdkProperty = (key: string) =>
  key.startsWith('$') || key === 'token' || key === 'distinct_id';

export function isAllowedAnalyticsEvent(name: string): boolean {
  return allowedEvents.has(name);
}

function sanitizeProperty(value: unknown): unknown {
  if (typeof value === 'string') {
    if (/^https?:\/\//i.test(value)) {
      try {
        const url = new URL(value);
        return `${url.origin}${sanitizeAnalyticsPath(url.pathname)}`;
      } catch {
        return '[redacted]';
      }
    }
    return value.startsWith('/') ? sanitizeAnalyticsPath(value) : value;
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeProperty);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !/^(?:\$initial_|\$session_entry_)?utm_/i.test(key))
        .map(([key, property]) => [key, sanitizeProperty(property)])
    );
  }
  return value;
}

const EMAIL = /[^\s"'<>@:;=]+@[^\s"'<>@;]+\.[a-z]{2,}/gi;
const EMBEDDED_URL = /https?:\/\/[^\s"'<>]+|(?<![\w.:/])\/[^\s"'<>]*/gi;

function scrubEmbeddedText(value: unknown): unknown {
  if (typeof value === 'string') {
    return value
      .replace(EMAIL, '[redacted]')
      .replace(EMBEDDED_URL, match => String(sanitizeProperty(match)));
  }
  if (Array.isArray(value)) return value.map(scrubEmbeddedText);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, property]) => [key, scrubEmbeddedText(property)])
    );
  }
  return value;
}

/** Click events carry element chains with links and attributes embedded in longer strings. */
export function sanitizeAutocaptureEvent(event: CaptureResult): CaptureResult {
  return sanitizeAnalyticsEvent({
    ...event,
    properties: scrubEmbeddedText(event.properties) as CaptureResult['properties'],
  });
}

export function sanitizeAnalyticsEvent(event: CaptureResult): CaptureResult {
  const properties = sanitizeProperty(event.properties) as CaptureResult['properties'];
  const allowedProperties = eventPropertyAllowlists[event.event];
  if (allowedProperties) {
    const hasOperation =
      event.event === AnalyticsEvent.MUTATION_FAILED && typeof properties.operation === 'string';
    for (const key of Object.keys(properties)) {
      if (hasOperation && mutationFailureContext.has(key)) continue;
      if (!isSdkProperty(key) && !allowedProperties.has(key)) delete properties[key];
    }
  }
  if (event.event === AnalyticsEvent.PAGE_VIEW) {
    delete properties.title;
    delete properties.$title;
  }
  return {
    ...event,
    properties,
    ...(event.$set && { $set: sanitizeProperty(event.$set) as CaptureResult['properties'] }),
    ...(event.$set_once && {
      $set_once: sanitizeProperty(event.$set_once) as CaptureResult['properties'],
    }),
  };
}
