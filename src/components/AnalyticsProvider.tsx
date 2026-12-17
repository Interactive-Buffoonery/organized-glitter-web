import React, { useEffect } from 'react';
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
import { FENCE_PREFIX, isDeletionAnalyticsBlocked } from '@/services/accountDeletion/analytics';
import {
  getAnalyticsEnabled,
  getBetaChoice,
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
  // Minimal autocapture; we instrument explicitly
  autocapture: false,
  capture_exceptions: false,
  mask_all_element_attributes: true,
  mask_all_text: true,
  mask_personal_data_properties: true,
};

function updateClient() {
  if (!posthogKey?.trim() || !posthogHost) return;
  const choice = betaSite && getAnalyticsEnabled() ? getBetaChoice() : null;
  if (!posthog.config.token) {
    // The beta must not load remote recording configuration before participation and account verification.
    if (isDeletionAnalyticsBlocked() || (betaSite && !choice)) return;
    posthog.init(posthogKey, {
      ...posthogOptions,
      ...(betaSite && { ...betaOptions, disable_session_recording: choice !== 'replay' }),
    });
  } else if (betaSite) {
    posthog.set_config({
      autocapture: choice ? betaOptions.autocapture : false,
      disable_session_recording: choice !== 'replay',
    });
  }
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
    const stop = initializeAnalyticsPreference(updateClient);
    // A tab can release its marker without ever creating a durable intent.
    const onStorage = (event: StorageEvent) => {
      if (
        event.newValue === null &&
        event.key?.startsWith(FENCE_PREFIX) &&
        !isDeletionAnalyticsBlocked()
      )
        syncAnalyticsConsent();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      stop();
    };
  }, []);

  const content = betaSite ? <BetaParticipation>{children}</BetaParticipation> : children;

  if (!posthogKey?.trim() || !posthogHost) {
    if (import.meta.env.DEV && !betaSite) {
      console.debug('[analytics] PostHog key or host missing, analytics disabled');
    }
    return <>{content}</>;
  }

  return (
    <PostHogProvider client={posthog}>
      <AnalyticsEffects />
      {content}
    </PostHogProvider>
  );
};
