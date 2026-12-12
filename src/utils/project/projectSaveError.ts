import { normalizeError, type ServiceError } from '@/services/errors';
import { isSessionChangedError } from '@/services/auth/sessionRecovery';
import { AnalyticsEvent } from '@/services/analytics-events';
import { capture } from '@/services/analytics-escape-hatch';
import { AlbumFullError } from '@/features/project-cover-album/coverAlbumCommands';

/** A failed relationship lookup means the project write has not started. */
export class ProjectRelationLookupError extends Error implements ServiceError {
  readonly reason = 'relation_lookup_failed';
  readonly type: ServiceError['type'];
  readonly status: ServiceError['status'];
  readonly retryable: boolean;

  constructor(
    readonly relation: 'company' | 'artist',
    cause: unknown
  ) {
    super(`Could not load the selected ${relation}`, { cause });
    this.name = 'ProjectRelationLookupError';
    const normalized = normalizeError(cause);
    this.type = normalized.type;
    this.status = normalized.status;
    this.retryable = normalized.retryable;
  }
}

export function isUncertainProjectSaveError(error: unknown): boolean {
  if (error instanceof ProjectRelationLookupError) return false;
  const normalized = normalizeError(error);
  // A gateway may return 5xx after PocketBase has committed the project.
  return (
    normalized.type !== 'auth' &&
    normalized.status !== 401 &&
    normalized.status !== 429 &&
    (normalized.status === 0 ||
      (normalized.status !== undefined && normalized.status >= 500) ||
      normalized.type === 'network' ||
      normalized.type === 'cancelled')
  );
}

export function getProjectSaveErrorMessage(error: unknown): string {
  if (error instanceof AlbumFullError) return `${error.message} Your changes are still here.`;
  if (isSessionChangedError(error)) {
    return 'Your session changed while this save completed. Check your library before trying again.';
  }
  const normalized = normalizeError(error);
  if (normalized.type === 'auth' || normalized.status === 401) {
    return 'Please sign in again to save your changes.';
  }

  if (error instanceof ProjectRelationLookupError) {
    if (normalized.type === 'network' || normalized.type === 'server') {
      return `We couldn't connect to load the selected ${error.relation}. Your changes are still here. Try saving again in a moment.`;
    }
    if (normalized.type === 'permission') {
      return `You don't have permission to use the selected ${error.relation}. Your changes are still here.`;
    }
    return `We couldn't load the selected ${error.relation}. Your changes are still here. Please try saving again.`;
  }

  if (isUncertainProjectSaveError(error)) {
    return "We couldn't confirm whether your changes were saved. Check the project before saving again.";
  }

  const reason = getServerRejectionReason(normalized);
  if (reason) return `${reason} Your changes are still here.`;

  return "We couldn't save your project. Your changes are still here. Please try saving again.";
}

/** PocketBase hooks reject with plain 400s whose message is the only explanation. */
function getServerRejectionReason(normalized: ServiceError): string | null {
  if (normalized.status === 403 || normalized.status === 404) return normalized.message;
  if (normalized.status !== 400) return null;
  if (normalized.fieldErrors) return normalized.message;
  return normalized.cause instanceof Error ? normalized.cause.message.trim() || null : null;
}

const SERVER_FIELD_NAME = /^[a-z_]{1,40}$/;

/** Sends only status, type and schema field names: never messages or values. */
export function reportProjectSaveFailure(
  operation: 'create' | 'update',
  error: unknown,
  context: { hasImage: boolean; hasTagChange: boolean }
): void {
  if (isSessionChangedError(error)) return;
  const normalized = normalizeError(error);
  capture(AnalyticsEvent.PROJECT_SAVE_FAILED, {
    operation,
    outcome: isUncertainProjectSaveError(error) ? 'uncertain' : 'failed',
    status: normalized.status ?? 0,
    error_type: normalized.type,
    reason:
      error instanceof AlbumFullError
        ? 'album_full'
        : error instanceof ProjectRelationLookupError
          ? `relation_lookup_${error.relation}`
          : undefined,
    field_names: Object.keys(normalized.fieldErrors ?? {})
      .filter(name => SERVER_FIELD_NAME.test(name))
      .sort(),
    has_image: context.hasImage,
    has_tag_change: context.hasTagChange,
  });
}
