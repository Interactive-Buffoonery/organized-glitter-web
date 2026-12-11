import { MutationCache, QueryClient, type Mutation } from '@tanstack/react-query';
import { ClientResponseError } from 'pocketbase';
import { capture } from '@/services/analytics-escape-hatch';
import { AnalyticsEvent } from '@/services/analytics-events';
import {
  captureSessionIdentity,
  isCurrentSessionIdentity,
  type SessionIdentity,
} from '@/services/auth/sessionIdentity';
import { isSessionChangedError } from '@/services/auth/sessionRecovery';
import { isNonRetryableError, normalizeError } from '@/services/errors';
import { createLogger } from '@/utils/logger';

const logger = createLogger('QueryClient');

/**
 * Shared retry policy for every query. Cancelled requests and errors the
 * classifier marks non-retryable (4xx, validation, unclassified) stop at once;
 * network failures, 429, and 5xx retry twice with backoff.
 */
export const defaultQueryRetry = (failureCount: number, error: unknown): boolean => {
  if (isNonRetryableError(error)) {
    logger.debug('Not retrying non-retryable error', { failureCount, error });
    return false;
  }
  return failureCount < 2;
};

type AnyMutation = Mutation<unknown, unknown, unknown>;

/** Project create and update already report through project_save_failed. */
const PROJECT_SAVE_LABELS = new Set(['project_create', 'project_update']);

function getMutationLabel(mutation: AnyMutation): string {
  const label = mutation.meta?.label;
  if (typeof label === 'string') return label;
  const key = mutation.options.mutationKey?.[0];
  return typeof key === 'string' ? key : 'unknown';
}

/** A failure that lands after an account switch belongs to the previous account. */
const mutationSessions = new WeakMap<AnyMutation, SessionIdentity>();

/** Sends a stable label, error class and status only: messages can hold user text. */
function reportMutationFailure(error: unknown, mutation: AnyMutation): void {
  const label = getMutationLabel(mutation);
  const session = mutationSessions.get(mutation);
  if (session && !isCurrentSessionIdentity(session)) return;
  if (PROJECT_SAVE_LABELS.has(label) || isSessionChangedError(error)) return;
  const status = normalizeError(error).status;
  capture(AnalyticsEvent.MUTATION_FAILED, {
    mutation_label: label,
    error_type:
      error instanceof ClientResponseError
        ? 'ClientResponseError'
        : error instanceof Error
          ? error.name
          : typeof error,
    ...(typeof status === 'number' && { status }),
  });
}

export const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onMutate: (_variables, mutation) => {
      mutationSessions.set(mutation, captureSessionIdentity());
    },
    onError: (error, _variables, _onMutateResult, mutation) =>
      reportMutationFailure(error, mutation),
  }),
  defaultOptions: {
    queries: {
      // Cache for 5 minutes by default
      staleTime: 5 * 60 * 1000,
      // Keep in cache for 10 minutes
      gcTime: 10 * 60 * 1000,
      retry: defaultQueryRetry,
      // Retry delay that increases exponentially
      retryDelay: attemptIndex => Math.min(1000 * 2 ** attemptIndex, 30000),
      // Focus and reconnect refetch only queries that are already stale.
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: false,
    },
  },
});
