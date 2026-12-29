/**
 * Dashboard settings service: navigation context + vertical-toggle persistence
 * @author @serabi
 */

import { ClientResponseError } from 'pocketbase';
import type {
  LegacyNextUp,
  LegacyPick,
  NextUpOrder,
  RandomizerMode,
  RandomizerTargetType,
} from '@/types/randomizer';
import { pb } from '@/lib/pocketbase';
import {
  captureSessionIdentity,
  isCurrentSessionIdentity,
  type SessionIdentity,
} from '@/services/auth/sessionIdentity';
import { UserDashboardSettingsResponse } from '@/types/pocketbase.types';
import { ErrorHandler } from './base/ErrorHandler';
import { createLogger } from '@/utils/logger';
const logger = createLogger('DashboardSettingsService');

export type VerticalToggles = {
  diamond_painting: boolean;
  coloring_books: boolean;
};

export const DEFAULT_VERTICAL_TOGGLES: VerticalToggles = {
  diamond_painting: true,
  coloring_books: false,
};

type SettingsRowWithVerticals = UserDashboardSettingsResponse & {
  vertical_enabled?: VerticalToggles | null;
};

const RANDOMIZER_MODES: RandomizerMode[] = ['diamond', 'coloring-book', 'coloring-page'];
const RANDOMIZER_TARGET_TYPES: RandomizerTargetType[] = [
  'diamond_project',
  'coloring_book',
  'coloring_page',
];

function createDefaultRandomizerNextUp(): LegacyNextUp {
  return {
    version: 1,
    targets: {},
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeNextUpTarget(mode: RandomizerMode, value: unknown): LegacyPick | null {
  if (!isPlainRecord(value)) return null;

  const { id, targetType, title, subtitle, href, savedAt } = value;
  if (
    typeof id !== 'string' ||
    typeof targetType !== 'string' ||
    typeof title !== 'string' ||
    typeof subtitle !== 'string' ||
    typeof href !== 'string' ||
    typeof savedAt !== 'string'
  ) {
    return null;
  }

  if (!RANDOMIZER_TARGET_TYPES.includes(targetType as RandomizerTargetType)) {
    return null;
  }

  return {
    id,
    mode,
    targetType: targetType as RandomizerTargetType,
    title,
    subtitle,
    href,
    savedAt,
  };
}

export function normalizeRandomizerNextUp(value: unknown): LegacyNextUp {
  if (!isPlainRecord(value) || value.version !== 1) {
    return createDefaultRandomizerNextUp();
  }

  const rawTargets = value.targets;
  if (!isPlainRecord(rawTargets)) {
    return createDefaultRandomizerNextUp();
  }

  const targets: LegacyNextUp['targets'] = {};

  RANDOMIZER_MODES.forEach(mode => {
    const target = normalizeNextUpTarget(mode, rawTargets[mode]);
    if (target) {
      targets[mode] = target;
    }
  });

  return {
    version: 1,
    targets,
  };
}

function normalizeVerticalToggles(value: unknown): VerticalToggles {
  if (value && typeof value === 'object') {
    const v = value as Partial<VerticalToggles>;
    const normalized = {
      diamond_painting: v.diamond_painting === true,
      coloring_books: v.coloring_books === true,
    };
    return normalized.diamond_painting || normalized.coloring_books
      ? normalized
      : { ...DEFAULT_VERTICAL_TOGGLES };
  }
  return { ...DEFAULT_VERTICAL_TOGGLES };
}

function assertAtLeastOneVerticalEnabled(verticals: VerticalToggles) {
  if (!verticals.diamond_painting && !verticals.coloring_books) {
    throw new Error('At least one tracker must be enabled.');
  }
}

async function createSettingsRowOrRecover(
  userId: string,
  data: Record<string, unknown>,
  operation: string
): Promise<string> {
  try {
    const created = await pb.collection('user_dashboard_settings').create({
      user: userId,
      ...data,
    });
    return (created as { id: string }).id;
  } catch (createError) {
    // A unique user index makes concurrent first-time settings writes race at
    // create. Re-read after any failed or ambiguous create response: if the
    // row now exists, apply this field-specific patch so neither write is lost.
    let existing: UserDashboardSettingsResponse;
    try {
      existing = await pb
        .collection('user_dashboard_settings')
        .getFirstListItem(pb.filter('user = {:userId}', { userId }));
    } catch {
      throw createError;
    }

    await pb.collection('user_dashboard_settings').update(existing.id, data);
    logger.warn('Recovered a concurrent dashboard settings create', { operation });
    return existing.id;
  }
}

let cachedRow: { session: SessionIdentity; id: string } | undefined;

function saveSettingsField(
  userId: string,
  field:
    | 'navigation_context'
    | 'coloring_navigation_context'
    | 'randomizer_next_up'
    | 'vertical_enabled',
  value: unknown
): Promise<string> {
  return ErrorHandler.handleAsync(async () => {
    const settings = pb.collection('user_dashboard_settings');
    const patch = { [field]: value };
    const session = captureSessionIdentity();
    const cached =
      cachedRow?.session.accountId === userId && isCurrentSessionIdentity(cachedRow.session)
        ? cachedRow
        : undefined;

    if (cached) {
      try {
        await settings.update(cached.id, patch);
        return cached.id;
      } catch (error) {
        if (cachedRow === cached) cachedRow = undefined;
        const handled = ErrorHandler.handleError(error, 'DashboardSettings.updateCached');
        if (handled.type !== 'not_found') throw handled;
      }
    }

    let record: UserDashboardSettingsResponse | undefined;
    try {
      record = await settings.getFirstListItem(pb.filter('user = {:userId}', { userId }));
    } catch (error) {
      const handled = ErrorHandler.handleError(error, 'DashboardSettings.lookup');
      if (handled.type !== 'not_found') throw handled;
    }

    const id = record ? record.id : await createSettingsRowOrRecover(userId, patch, field);
    if (record) await settings.update(id, patch);
    if (session.accountId === userId && isCurrentSessionIdentity(session))
      cachedRow = { session, id };
    return id;
  }, `DashboardSettings.save.${field}`);
}

export class DashboardSettingsService {
  static async getHomePins(userId: string): Promise<string[]> {
    const result = await pb.collection('user_dashboard_settings').getList(1, 1, {
      filter: pb.filter('user = {:userId}', { userId }),
      fields: 'home_pins',
      requestKey: null,
    });
    const pins: unknown = result.items[0]?.home_pins;
    if (pins == null) return [];
    if (!Array.isArray(pins) || !pins.every(key => typeof key === 'string')) {
      throw new Error('Invalid Home pins');
    }
    return [...new Set<string>(pins)];
  }

  static async saveHomePins(userId: string, previous: string[], next: string[]) {
    const session = captureSessionIdentity();
    if (session.accountId !== userId || !isCurrentSessionIdentity(session))
      throw new Error('Account changed');
    const result = await pb.send<{ pins: string[] }>('/api/home/pins', {
      method: 'POST',
      body: { previous, next },
      requestKey: null,
    });
    if (!isCurrentSessionIdentity(session) || JSON.stringify(result.pins) !== JSON.stringify(next))
      throw new Error('Home pins were not saved.');
    return result.pins;
  }

  /**
   * Load the persisted navigation context for a user. Returns `null` when no
   * record exists yet (first dashboard visit) or when the field is empty.
   * Generic over the consumer's narrow shape so the service stays decoupled
   * from `DashboardFilterContext`.
   */
  static async loadNavigationContext<T = unknown>(userId: string): Promise<T | null> {
    return ErrorHandler.handleAsync(async () => {
      try {
        const record = await pb
          .collection('user_dashboard_settings')
          .getFirstListItem<UserDashboardSettingsResponse<unknown, unknown, T>>(
            pb.filter('user = {:userId}', { userId })
          );
        return (record.navigation_context ?? null) as T | null;
      } catch (error) {
        const handled = ErrorHandler.handleError(error, 'DashboardSettings.loadNavigationContext');
        if (handled.type === 'not_found') return null;
        throw handled;
      }
    }, 'DashboardSettings.loadNavigationContext');
  }

  /**
   * Save navigation context (upsert: finds existing record or creates new).
   */
  static async saveNavigationContext(userId: string, navigationContext: unknown): Promise<string> {
    return saveSettingsField(userId, 'navigation_context', navigationContext);
  }

  /**
   * Read the user's vertical-toggle preferences. Returns defaults
   * (`{ diamond_painting: true, coloring_books: false }`) when no settings row
   * exists yet; never throws on `not_found`. The server-side hook
   * (`pb_hooks/dashboard_settings.pb.js`) enforces the at-least-one-enabled
   * invariant, so callers can trust the returned shape.
   */
  static async getVerticalToggles(userId: string): Promise<VerticalToggles> {
    return ErrorHandler.handleAsync(async () => {
      try {
        const record = (await pb
          .collection('user_dashboard_settings')
          .getFirstListItem(pb.filter('user = {:userId}', { userId }))) as SettingsRowWithVerticals;
        return normalizeVerticalToggles(record.vertical_enabled);
      } catch (error) {
        const handled = ErrorHandler.handleError(error, 'DashboardSettings.getVerticalToggles');
        if (handled.type === 'not_found') {
          return { ...DEFAULT_VERTICAL_TOGGLES };
        }
        throw handled;
      }
    }, 'DashboardSettings.getVerticalToggles');
  }

  /**
   * Save coloring navigation context (upsert: finds existing record or creates new).
   * Writes only the `coloring_navigation_context` column so diamond's
   * `navigation_context` is never touched by coloring writes.
   */
  static async saveColoringNavigationContext(
    userId: string,
    coloringNavigationContext: unknown
  ): Promise<string> {
    return saveSettingsField(userId, 'coloring_navigation_context', coloringNavigationContext);
  }

  /**
   * Read the user's saved coloring filter state. Returns null when no record
   * exists or the column has never been written (caller decides defaults).
   */
  static async getColoringNavigationContext(userId: string): Promise<unknown | null> {
    return ErrorHandler.handleAsync(async () => {
      try {
        const record = await pb
          .collection('user_dashboard_settings')
          .getFirstListItem(pb.filter('user = {:userId}', { userId }));
        return (record as UserDashboardSettingsResponse).coloring_navigation_context ?? null;
      } catch (error) {
        const handled = ErrorHandler.handleError(
          error,
          'DashboardSettings.getColoringNavigationContext'
        );
        if (handled.type === 'not_found') {
          return null;
        }
        throw handled;
      }
    }, 'DashboardSettings.getColoringNavigationContext');
  }

  static async getRandomizerNextUp(userId: string): Promise<NextUpOrder> {
    const session = captureSessionIdentity();
    if (session.accountId !== userId) throw new Error('Account changed');
    let result: { pins: string[] };
    try {
      result = await pb.send('/api/randomizer/pins', { method: 'GET', requestKey: null });
    } catch (error) {
      if (!(error instanceof ClientResponseError && error.status === 404)) throw error;
      if (!isCurrentSessionIdentity(session)) throw new Error('Account changed');
      const rows = await pb.collection('user_dashboard_settings').getList(1, 1, {
        filter: pb.filter('user = {:userId}', { userId }),
        fields: 'randomizer_next_up',
        requestKey: null,
      });
      if (!isCurrentSessionIdentity(session)) throw new Error('Account changed');
      return normalizeRandomizerNextUp(rows.items[0]?.randomizer_next_up);
    }
    if (!isCurrentSessionIdentity(session) || !Array.isArray(result.pins))
      throw new Error('Could not load Next up.');
    return { version: 2, pins: result.pins };
  }

  static async saveRandomizerNextUp(userId: string, previous: NextUpOrder, next: NextUpOrder) {
    const session = captureSessionIdentity();
    if (session.accountId !== userId || previous.version !== next.version)
      throw new Error('Account or storage changed');
    if (next.version === 1) {
      await saveSettingsField(userId, 'randomizer_next_up', next);
    } else if (previous.version === 2) {
      const result = await pb.send<{ pins: string[] }>('/api/randomizer/pins', {
        method: 'POST',
        body: { previous: previous.pins, next: next.pins },
        requestKey: null,
      });
      if (JSON.stringify(result.pins) !== JSON.stringify(next.pins))
        throw new Error('Could not save Next up.');
    }
    if (!isCurrentSessionIdentity(session)) throw new Error('Account changed');
    return next;
  }

  static async saveVerticalToggles(userId: string, verticals: VerticalToggles): Promise<string> {
    assertAtLeastOneVerticalEnabled(verticals);

    return saveSettingsField(userId, 'vertical_enabled', verticals);
  }
}
