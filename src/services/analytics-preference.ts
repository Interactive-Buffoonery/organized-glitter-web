import posthog from 'posthog-js';
import { isDeletionAnalyticsBlocked } from '@/services/accountDeletion/analytics';
import { getCurrentUser, onAuthChange } from '@/services/auth';
import { UsersService } from '@/services/pocketbase/users.service';
import { createLogger } from '@/utils/logger';

import { isBetaSite } from '@/utils/analytics/betaSite';

type BetaChoice = 'activity' | 'replay' | null;
const betaKey = 'og:beta:participation:v1';
let betaChoice: BetaChoice = null;

export function getBetaChoice() {
  return betaChoice;
}

function readBetaChoice(): BetaChoice {
  try {
    const choice = localStorage.getItem(betaKey);
    return choice === 'activity' || choice === 'replay' ? choice : null;
  } catch {
    return null;
  }
}

let betaVerificationPending = false;
let verifiedBetaAccount: string | null = null;

function applyBetaChoice(choice: BetaChoice) {
  betaChoice = choice;
  const accountId = getCurrentUser()?.id ?? null;
  publish({
    accountId,
    enabled: !!choice && !!accountId && accountId === verifiedBetaAccount,
    ready: true,
    saving: false,
    loadFailed: false,
  });
}

export function setBetaChoice(choice: BetaChoice) {
  if (!isBetaSite()) return;
  try {
    if (choice) localStorage.setItem(betaKey, choice);
    else localStorage.removeItem(betaKey);
  } catch {
    logger.warn('Could not save beta participation in this browser');
  }
  applyBetaChoice(choice);
}

const logger = createLogger('AnalyticsPreference');
export const ACCOUNT_CONSENT_STORAGE_KEY = 'og:analytics:account-consent';
const HEALTHY_PREFERENCE_REFRESH_MS = 5 * 60_000;
const PREFERENCE_RETRY_TICK_MS = 30_000;
let rememberedConsent: { accountId: string; enabled: boolean } | undefined;
const listeners = new Set<() => void>();
const saveSettledListeners = new Set<(reread: boolean) => void>();
let state = {
  accountId: null as string | null,
  enabled: false,
  ready: false,
  saving: false,
  loadFailed: false,
};
let generation = 0;
let revision = 0;

export function getAnalyticsPreference() {
  return state;
}

export function getAnalyticsEnabled(): boolean {
  return (
    !isDeletionAnalyticsBlocked() &&
    state.ready &&
    state.enabled &&
    (getCurrentUser()?.id ?? null) === state.accountId
  );
}

let configureClient: (() => void) | undefined;

export function syncAnalyticsConsent(): void {
  configureClient?.();
  if (posthog.config.token) applyAnalyticsConsent();
  listeners.forEach(listener => listener());
}

function applyAnalyticsConsent(): void {
  if (getAnalyticsEnabled()) {
    const user = getCurrentUser();
    const existingAccount = posthog.get_property('$user_id');
    if (existingAccount && existingAccount !== user?.id) posthog.reset();
    posthog.opt_in_capturing({ captureEventName: false });
    if (user && posthog.get_distinct_id() !== user.id) {
      posthog.identify(user.id, { created: user.created });
    }
  } else {
    if (!getCurrentUser() && posthog.get_property('$user_id')) posthog.reset();
    posthog.opt_out_capturing();
    posthog.stopSessionRecording();
  }
}

function rememberConsent(accountId: string, enabled: boolean): void {
  rememberedConsent = { accountId, enabled };
  try {
    localStorage.setItem(ACCOUNT_CONSENT_STORAGE_KEY, JSON.stringify(rememberedConsent));
  } catch {
    try {
      localStorage.removeItem(ACCOUNT_CONSENT_STORAGE_KEY);
    } catch {
      // Storage may be entirely blocked; the in-memory opt-out still takes precedence.
    }
    logger.warn('Could not store remembered analytics preference');
  }
}

function publish(next: typeof state): void {
  state = next;
  if (!isBetaSite() && next.ready && next.accountId && !next.saving) {
    rememberConsent(next.accountId, next.enabled);
  }
  syncAnalyticsConsent();
}

export function subscribeAnalyticsPreference(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSignedOutAnalyticsEnabled(): boolean {
  const isMemoryEnabled = rememberedConsent?.enabled !== false;
  if (!isMemoryEnabled) return false;
  try {
    const stored = localStorage.getItem(ACCOUNT_CONSENT_STORAGE_KEY);
    return stored ? JSON.parse(stored)?.enabled !== false : isMemoryEnabled;
  } catch {
    logger.debug('Could not read remembered analytics preference');
    return isMemoryEnabled;
  }
}

/** Forgets a deleted account's remembered choice so signed-out capture uses the default. */
export function clearRememberedAnalyticsConsent(accountId: string): void {
  if (rememberedConsent?.accountId === accountId) rememberedConsent = undefined;
  try {
    const stored = localStorage.getItem(ACCOUNT_CONSENT_STORAGE_KEY);
    if (stored && JSON.parse(stored)?.accountId === accountId) {
      localStorage.removeItem(ACCOUNT_CONSENT_STORAGE_KEY);
    }
  } catch {
    logger.warn('Could not clear remembered analytics preference');
  }
  if (!isBetaSite() && state.ready && !state.accountId) {
    publish({ ...state, enabled: getSignedOutAnalyticsEnabled() });
  }
}

export function initializeAnalyticsPreference(updateClient?: () => void): () => void {
  configureClient = updateClient;
  if (isBetaSite()) {
    betaChoice = readBetaChoice();
    let verifiedToken: string | undefined;
    const verify = async (token?: string) => {
      const accountId = getCurrentUser()?.id;
      if (token && token === verifiedToken && accountId === verifiedBetaAccount) return;
      const check = ++generation;
      verifiedToken = undefined;
      verifiedBetaAccount = null;
      betaVerificationPending = !!accountId;
      applyBetaChoice(betaChoice);
      if (!accountId) return;
      // The auth store commits its session epoch after the change listeners return.
      if (token) await Promise.resolve();
      if (check !== generation || accountId !== getCurrentUser()?.id) return;
      const valid = await UsersService.verifySession(accountId).catch(() => {
        if (check === generation) logger.warn('Beta analytics session could not be verified');
        return false;
      });
      if (check !== generation) return;
      betaVerificationPending = false;
      if (valid && accountId === getCurrentUser()?.id) {
        verifiedToken = token;
        verifiedBetaAccount = accountId;
      }
      applyBetaChoice(betaChoice);
    };
    const retry = () => {
      if (betaChoice && !verifiedBetaAccount && !betaVerificationPending && getCurrentUser())
        verify();
    };
    const stop = onAuthChange(verify, true);
    window.addEventListener('online', retry);
    window.addEventListener('focus', retry);
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === betaKey) applyBetaChoice(readBetaChoice());
    };
    window.addEventListener('storage', onStorage);
    return () => {
      configureClient = undefined;
      stop();
      generation++;
      betaVerificationPending = false;
      window.removeEventListener('online', retry);
      window.removeEventListener('focus', retry);
      verifiedBetaAccount = null;
      window.removeEventListener('storage', onStorage);
      applyBetaChoice(null);
    };
  }
  let active = true;
  let unsubscribeRecord: (() => Promise<void>) | undefined;
  let unsubscribeConnect: (() => Promise<void>) | undefined;
  const stopSubscription = (unsubscribe?: () => Promise<void>) => {
    if (unsubscribe)
      void unsubscribe().catch(() => logger.warn('Account analytics unsubscribe failed'));
  };
  let loading = false;
  // Recovery events during a read or save may follow missed changes, so read once more.
  let isRereadQueued = false;
  let lastSuccessfulRefresh = 0;

  const refresh = async () => {
    const accountId = getCurrentUser()?.id ?? null;
    if (!active) return;
    if (loading || state.saving) {
      isRereadQueued = true;
      return;
    }
    const currentGeneration = generation;
    const currentRevision = revision;
    if (!accountId) return;
    loading = true;
    try {
      const optOut = await UsersService.getAnalyticsOptOut(accountId);
      if (active && generation === currentGeneration && revision === currentRevision) {
        lastSuccessfulRefresh = Date.now();
        publish({ accountId, enabled: !optOut, ready: true, saving: false, loadFailed: false });
      }
    } catch {
      if (active && generation === currentGeneration && revision === currentRevision) {
        publish({ ...state, enabled: false, ready: false, loadFailed: true });
      }
      logger.warn('Could not load account analytics preference');
    } finally {
      if (generation === currentGeneration) {
        loading = false;
        if (isRereadQueued) {
          isRereadQueued = false;
          void refresh();
        }
      }
    }
  };

  const refreshAfterSave = (reread: boolean) => {
    if (reread) isRereadQueued = true;
    if (active && isRereadQueued && !loading && !state.saving) {
      isRereadQueued = false;
      void refresh();
    }
  };
  saveSettledListeners.add(refreshAfterSave);

  const changeAccount = () => {
    const accountId = getCurrentUser()?.id ?? null;
    if (accountId === state.accountId && state.saving) return;
    generation += 1;
    const currentGeneration = generation;
    loading = false;
    isRereadQueued = false;
    stopSubscription(unsubscribeRecord);
    unsubscribeRecord = undefined;
    stopSubscription(unsubscribeConnect);
    unsubscribeConnect = undefined;
    publish({
      accountId,
      enabled: !accountId && getSignedOutAnalyticsEnabled(),
      ready: !accountId,
      saving: false,
      loadFailed: false,
    });
    if (!accountId) return;
    // The auth store commits the new session epoch after its listeners return.
    queueMicrotask(() => {
      if (active && generation === currentGeneration) void refresh();
    });
    void UsersService.subscribeAnalyticsPreference(accountId, optOut => {
      if (active && currentGeneration === generation) {
        if (state.saving) {
          isRereadQueued = true;
          if (optOut) revision += 1;
          return;
        }
        revision += 1;
        publish({ accountId, enabled: !optOut, ready: true, saving: false, loadFailed: false });
      }
    })
      .then(unsubscribe => {
        if (!active || currentGeneration !== generation) stopSubscription(unsubscribe);
        else unsubscribeRecord = unsubscribe;
      })
      .catch(() => logger.warn('Account analytics subscription unavailable'));
    void UsersService.subscribeRealtimeConnect(() => {
      if (active && currentGeneration === generation) void refresh();
    })
      .then(unsubscribe => {
        if (!active || currentGeneration !== generation) stopSubscription(unsubscribe);
        else unsubscribeConnect = unsubscribe;
      })
      .catch(() => logger.warn('Account analytics reconnect subscription unavailable'));
  };

  const removeAuthListener = onAuthChange(changeAccount, true);
  const refreshIfVisible = () => {
    if (document.visibilityState === 'visible') void refresh();
  };
  window.addEventListener('focus', refreshIfVisible);
  document.addEventListener('visibilitychange', refreshIfVisible);
  const interval = window.setInterval(() => {
    if (
      document.visibilityState === 'visible' &&
      (state.loadFailed ||
        !unsubscribeRecord ||
        Date.now() - lastSuccessfulRefresh >= HEALTHY_PREFERENCE_REFRESH_MS)
    ) {
      void refresh();
    }
  }, PREFERENCE_RETRY_TICK_MS);
  return () => {
    configureClient = undefined;
    active = false;
    saveSettledListeners.delete(refreshAfterSave);
    generation += 1;
    removeAuthListener();
    stopSubscription(unsubscribeRecord);
    stopSubscription(unsubscribeConnect);
    window.removeEventListener('focus', refreshIfVisible);
    document.removeEventListener('visibilitychange', refreshIfVisible);
    window.clearInterval(interval);
    publish({ accountId: null, enabled: false, ready: false, saving: false, loadFailed: false });
  };
}

export async function setAnalyticsEnabled(enabled: boolean): Promise<void> {
  const accountId = getCurrentUser()?.id;
  if (isBetaSite() || !accountId || accountId !== state.accountId || !state.ready || state.saving) {
    throw new Error('Account analytics preference is not ready');
  }
  const currentGeneration = generation;
  const saveRevision = ++revision;
  let staleRecovery = false;
  // A pending opt-out can only reduce capture, including after sign-out.
  if (!enabled) rememberConsent(accountId, false);
  publish({ ...state, enabled: enabled ? state.enabled : false, saving: true });
  try {
    const optOut = await UsersService.updateAnalyticsOptOut(accountId, !enabled);
    if (generation === currentGeneration) {
      publish({
        accountId,
        enabled: !optOut && revision === saveRevision,
        ready: true,
        saving: false,
        loadFailed: false,
      });
    }
  } catch (error) {
    if (generation !== currentGeneration) return;
    if (generation === currentGeneration) {
      publish({ ...state, enabled: false, ready: false, saving: false, loadFailed: true });
      try {
        const recoveryRevision = revision;
        const optOut = await UsersService.getAnalyticsOptOut(accountId);
        staleRecovery = revision !== recoveryRevision;
        if (generation === currentGeneration && !staleRecovery) {
          publish({ accountId, enabled: !optOut, ready: true, saving: false, loadFailed: false });
          if (optOut === !enabled) return;
        }
      } catch {
        logger.warn('Could not confirm account analytics preference after save failure');
      }
    }
    throw error;
  } finally {
    if (generation === currentGeneration) {
      saveSettledListeners.forEach(listener => listener(staleRecovery));
    }
  }
}

export function captureAccountAnalyticsEvent(
  event: string,
  properties: Record<string, unknown>
): void {
  const accountId = getCurrentUser()?.id;
  if (!accountId || state.accountId !== accountId) return;
  const capture = () => {
    if (getAnalyticsEnabled()) posthog.capture(event, properties);
  };
  const ready = () => state.ready && !betaVerificationPending;
  if (ready()) {
    capture();
    return;
  }
  const unsubscribe = subscribeAnalyticsPreference(() => {
    if (state.accountId !== accountId || ready()) {
      unsubscribe();
      window.clearTimeout(timeout);
      if (state.accountId === accountId) capture();
    }
  });
  const timeout = window.setTimeout(unsubscribe, 15_000);
}
