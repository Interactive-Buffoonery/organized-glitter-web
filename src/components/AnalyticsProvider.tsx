import React, { useEffect, useSyncExternalStore } from 'react';
import { PostHogProvider } from '@posthog/react';
import posthog, { type CaptureResult, type PostHogConfig } from 'posthog-js';
import { useAnalytics } from '@/hooks/useAnalytics';
import { sanitizeAnalyticsPath } from '@/utils/analytics/sanitizePath';
import { isBetaSite } from '@/utils/analytics/betaSite';
import {
  isAllowedAnalyticsEvent,
  sanitizeAnalyticsEvent,
  sanitizeAutocaptureEvent,
} from '@/utils/analytics/sanitizeEvent';
import { enrichWebAnalyticsEvent } from '@/utils/analytics/webContext';
import {
  disableDeletionAnalyticsForPage,
  installDeletionAnalyticsFence,
} from '@/services/accountDeletion/analytics';
import { createLogger } from '@/utils/logger';

import {
  getAnalyticsEnabled,
  getBetaChoice,
  subscribeAnalyticsPreference,
  initializeAnalyticsPreference,
  syncAnalyticsConsent,
} from '@/services/analytics-preference';

import { BetaParticipation } from './BetaParticipation';

const posthogKey = import.meta.env.VITE_PUBLIC_POSTHOG_KEY as string | undefined;
const posthogHost = import.meta.env.VITE_PUBLIC_POSTHOG_HOST?.trim();

const betaSite = isBetaSite();

function replayUrl(value: string) {
  try {
    const url = new URL(value, window.location.origin);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '[redacted]';
    return url.origin + sanitizeAnalyticsPath(url.pathname);
  } catch {
    return '[redacted]';
  }
}

const betaOptions: Partial<PostHogConfig> = {
  // Replay waits for the project's remote config, which this flag would block.
  advanced_disable_flags: false,
  disable_session_recording: false,
  enable_recording_console_log: false,
  // The project setting can turn on console log capture by itself; drop every record.
  logs: { beforeSend: () => null },
  session_recording: {
    maskAllInputs: true,
    maskTextSelector: '[contenteditable]',
    blockSelector: 'input[type="file"]',
    maskCapturedNetworkRequestFn: request => ({ ...request, name: replayUrl(request.name) }),
    maskAttributeFn: (name, value) => {
      if (name === 'href' || name === 'src' || name === 'action') return replayUrl(value);
      return value.replace(/([?&]token=)[^&#\s"']*/gi, '$1[redacted]');
    },
    recordHeaders: false,
    recordBody: false,
  },
  autocapture: {
    dom_event_allowlist: ['click'],
    element_attribute_ignorelist: ['data-value', 'href', 'src', 'title', 'aria-label'],
  },
};

type ReplayEvent = { type?: number; data?: { href?: unknown } };

// Replay meta events and event properties carry the page URL, which can hold account tokens.
function sanitizeReplayEvent(event: CaptureResult): CaptureResult {
  const { $snapshot_data: data, ...properties } = event.properties;
  const safeProperties = sanitizeAnalyticsEvent({ ...event, properties }).properties;
  const safeData = Array.isArray(data)
    ? data.map((item: ReplayEvent) =>
        item?.type === 4 && typeof item.data?.href === 'string'
          ? { ...item, data: { ...item.data, href: replayUrl(item.data.href) } }
          : item
      )
    : data;
  return { ...event, properties: { ...safeProperties, $snapshot_data: safeData } };
}

const sanitizeOutgoingEvent = (event: CaptureResult) => {
  if (betaSite && event.event === '$snapshot') {
    return getBetaChoice() === 'replay' ? sanitizeReplayEvent(event) : null;
  }
  if (betaSite && event.event === '$autocapture') {
    return enrichWebAnalyticsEvent(sanitizeAutocaptureEvent(event));
  }
  return isAllowedAnalyticsEvent(event.event)
    ? enrichWebAnalyticsEvent(sanitizeAnalyticsEvent(event))
    : null;
};

const posthogOptions: Partial<PostHogConfig> = {
  api_host: posthogHost,
  before_send: event => (event && getAnalyticsEnabled() ? sanitizeOutgoingEvent(event) : null),
  opt_out_capturing_by_default: !getAnalyticsEnabled(),
  ui_host: 'https://us.posthog.com',
  advanced_disable_flags: true,
  advanced_disable_feature_flags: true,
  // We handle pageviews manually via react-router
  capture_pageview: false,
  capture_pageleave: false,
  capture_heatmaps: false,
  capture_dead_clicks: false,
  capture_performance: false,
  rageclick: false,
  disable_product_tours: true,
  disable_conversations: true,
  disable_web_experiments: true,
  save_campaign_params: false,
  // Respect Do Not Track
  respect_dnt: true,
  persistence: 'localStorage',
  cross_subdomain_cookie: false,
  secure_cookie: true,
  disable_session_recording: true,
  disable_surveys: true,
  // Batch events to reduce network requests
  request_batching: true,
  // Minimal autocapture; we instrument explicitly
  autocapture: false,
  capture_exceptions: false,
  mask_all_element_attributes: true,
  mask_all_text: true,
  mask_personal_data_properties: true,
};

function initializeClient() {
  if (!posthogKey?.trim() || !posthogHost) return;
  const client = posthog.init(posthogKey, {
    ...posthogOptions,
    ...(betaSite && { ...betaOptions, disable_session_recording: getBetaChoice() !== 'replay' }),
  });
  if (!client) return;
  if (installDeletionAnalyticsFence()) {
    syncAnalyticsConsent();
    return client;
  }
  disableDeletionAnalyticsForPage();
  createLogger('AnalyticsProvider').error(
    'Analytics disabled because deletion transport protection is unavailable'
  );
}

// The beta must not even load remote recording configuration before Continue.
let posthogClient = betaSite ? undefined : initializeClient();

function updateBetaClient() {
  const choice = getAnalyticsEnabled() ? getBetaChoice() : null;
  if (!posthogClient) {
    if (choice) posthogClient = initializeClient();
    return;
  }
  posthogClient.set_config({
    autocapture: choice ? betaOptions.autocapture : false,
    disable_session_recording: choice !== 'replay',
  });
}

/**
 * Side-effect component that runs useAnalytics() inside the provider context.
 * Handles identify/reset and SPA pageview tracking.
 */
const AnalyticsEffects: React.FC = () => {
  useAnalytics();
  return null;
};

/**
 * Wraps children with the official PostHog React provider.
 * If either the key or host is missing, renders children without PostHog.
 */
export const AnalyticsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    const unsubscribe = betaSite ? subscribeAnalyticsPreference(updateBetaClient) : undefined;
    const stop = initializeAnalyticsPreference();
    return () => {
      stop();
      unsubscribe?.();
    };
  }, []);

  const enabled = useSyncExternalStore(subscribeAnalyticsPreference, getAnalyticsEnabled);
  // Keep the app mounted when a session check completes or the account changes.
  const client = betaSite ? posthog : posthogClient;
  const content = betaSite ? <BetaParticipation>{children}</BetaParticipation> : children;

  if (!client) {
    if (import.meta.env.DEV && !betaSite) {
      console.debug('[analytics] PostHog key or host missing, analytics disabled');
    }
    return <>{content}</>;
  }

  return (
    <PostHogProvider client={client}>
      {(!betaSite || (enabled && posthogClient)) && <AnalyticsEffects />}
      {content}
    </PostHogProvider>
  );
};
