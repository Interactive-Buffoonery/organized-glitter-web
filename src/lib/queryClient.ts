import { MutationCache, QueryClient, type Mutation } from '@tanstack/react-query';
import { ClientResponseError } from 'pocketbase';
import { capture } from '@/services/analytics-escape-hatch';
import { mutationDetails, mutationFailureReason } from '@/services/mutationAnalytics';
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

/** Keep each outcome with the session that started the write. */
const mutationSessions = new WeakMap<AnyMutation, SessionIdentity>();

function mutationErrorClass(error: unknown) {
  if (error instanceof ClientResponseError) return 'ClientResponseError';
  if (error instanceof TypeError) return 'TypeError';
  if (error instanceof Error) return 'Error';
  return typeof error;
}

function reportMutationOutcome(
  mutation: AnyMutation,
  variables: unknown,
  outcome: { success: true } | { success: false; error: unknown }
): void {
  try {
    const label = getMutationLabel(mutation);
    if (PROJECT_SAVE_LABELS.has(label)) return;
    const details = mutationDetails(label, variables, mutation.meta);
    // Ordinary page status changes already have a product event.
    if (outcome.success && (!details || details.operation === 'set_status')) return;
    const session = mutationSessions.get(mutation);
    if (!session || !isCurrentSessionIdentity(session)) return;
    if (outcome.success) {
      capture(AnalyticsEvent.MUTATION_SUCCEEDED, { mutation_label: label, ...details });
      return;
    }
    const { error } = outcome;
    if (isSessionChangedError(error)) return;
    const { status, type } = normalizeError(error);
    const reason = mutationFailureReason(details?.operation, error, status);
    capture(AnalyticsEvent.MUTATION_FAILED, {
      mutation_label: label,
      ...details,
      ...(reason && { reason }),
      error_type: details ? type : mutationErrorClass(error),
      ...(typeof status === 'number' && { status }),
    });
  } catch {
    // React Query awaits these callbacks. An SDK error must never change a write's outcome.
    logger.warn('Could not report mutation outcome');
  }
}

export const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onMutate: (_variables, mutation) => {
      mutationSessions.set(mutation, captureSessionIdentity());
    },
    onSuccess: (_data, variables, _onMutateResult, mutation) =>
      reportMutationOutcome(mutation, variables, { success: true }),
    onError: (error, variables, _onMutateResult, mutation) =>
      reportMutationOutcome(mutation, variables, { success: false, error }),
  }),
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      retry: defaultQueryRetry,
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

// Keep the last import available on Back until another file is chosen or the session ends.
queryClient.setQueryDefaults(['coloringCsvResult'], { gcTime: Infinity });
