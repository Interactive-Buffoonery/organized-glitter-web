import React, { useEffect } from 'react';
import { PostHogProvider } from '@posthog/react';
import posthog, { type CaptureResult, type PostHogConfig } from 'posthog-js';
import { useAnalytics } from '@/hooks/useAnalytics';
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
  initializeAnalyticsPreference,
  syncAnalyticsConsent,
} from '@/services/analytics-preference';

const posthogKey = import.meta.env.VITE_PUBLIC_POSTHOG_KEY as string | undefined;
const posthogHost = import.meta.env.VITE_PUBLIC_POSTHOG_HOST?.trim();

const betaSite = isBetaSite();

// Beta only: session replay and click tracking, with typed input, notes and file tokens hidden.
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
    maskAttributeFn: (_name, value) => value.replace(/([?&]token=)[^&#\s"']*/gi, '$1[redacted]'),
    recordHeaders: false,
    recordBody: false,
  },
  // Element text and these attributes can hold craft titles, tag names and file names.
  autocapture: {
    element_attribute_ignorelist: [
      'aria-label',
      'aria-description',
      'aria-valuetext',
      'title',
      'alt',
      'placeholder',
      'value',
      'src',
      'srcset',
      'download',
    ],
  },
  mask_all_element_attributes: false,
};

const sanitizeOutgoingEvent = (event: CaptureResult) => {
  if (betaSite && event.event === '$snapshot') return event;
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
  ...(betaSite && betaOptions),
};

// Initialize before React effects, including child capture calls, can run.
let posthogClient =
  posthogKey?.trim() && posthogHost ? posthog.init(posthogKey, posthogOptions) : undefined;

if (posthogClient) {
  if (installDeletionAnalyticsFence()) syncAnalyticsConsent();
  else {
    disableDeletionAnalyticsForPage();
    posthogClient = undefined;
    createLogger('AnalyticsProvider').error(
      'Analytics disabled because deletion transport protection is unavailable'
    );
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
  useEffect(() => initializeAnalyticsPreference(), []);

  if (!posthogClient) {
    if (import.meta.env.DEV) {
      console.debug('[analytics] PostHog key or host missing, analytics disabled');
    }
    return <>{children}</>;
  }

  return (
    <PostHogProvider client={posthogClient}>
      <AnalyticsEffects />
      {children}
    </PostHogProvider>
  );
};
