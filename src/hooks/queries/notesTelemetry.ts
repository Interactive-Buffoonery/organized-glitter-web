import { isCancelledError, type Query, type QueryClient } from '@tanstack/react-query';
import { capture } from '@/services/analytics-escape-hatch';
import { AnalyticsEvent } from '@/services/analytics-events';
import { getAnalyticsEnabled } from '@/services/analytics-preference';
import {
  captureSessionIdentity,
  isCurrentSessionIdentity,
  type SessionIdentity,
} from '@/services/auth/sessionIdentity';
import { isSessionChangedError } from '@/services/auth/sessionRecovery';

// Observe each network load once, regardless of retries, rerenders or shared observers.
export function observeNotesLoads(client: QueryClient) {
  const sessions = new WeakMap<Query, SessionIdentity>();
  return client.getQueryCache().subscribe(event => {
    if (event.type !== 'updated') return;
    const { query, action } = event;
    const surface = query.meta?.notesSurface;
    if (
      surface !== 'feed' &&
      surface !== 'archive' &&
      surface !== 'history' &&
      surface !== 'history_archive'
    )
      return;
    if (action.type === 'fetch') {
      sessions.delete(query);
      if (getAnalyticsEnabled()) sessions.set(query, captureSessionIdentity());
      return;
    }
    if (action.type !== 'success' && action.type !== 'error') return;
    if (action.type === 'success' && action.manual) return;
    const session = sessions.get(query);
    sessions.delete(query);
    if (!session || !isCurrentSessionIdentity(session) || !getAnalyticsEnabled()) return;
    if (
      action.type === 'error' &&
      (isCancelledError(action.error) || isSessionChangedError(action.error))
    )
      return;
    capture(AnalyticsEvent.NOTES_LOAD_RESULT, {
      surface,
      outcome: action.type === 'success' ? 'loaded' : 'failed',
    });
  });
}
