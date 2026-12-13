/**
 * Users service: profile queries and mutations for user records
 * @author @serabi
 */

import PocketBase, { BaseAuthStore, type RecordModel, type UnsubscribeFunc } from 'pocketbase';
import { WHATS_NEW_RELEASE } from '@/lib/announcements';
import { pb } from '@/lib/pocketbase';
import { Collections, UsersResponse } from '@/types/pocketbase.types';
import { UserDTO } from '@/services/types';
import { ErrorHandler } from './base/ErrorHandler';
import { isAuthenticated, getCurrentUserId } from '@/services/auth';
import { createLogger } from '@/utils/logger';
import { FilterBuilder } from '@/services/pocketbase/base/filterBuilder';
import { resolvePalette, resolveThemePreference } from '@/lib/theme';
import type { AppTheme, Palette } from '@/lib/theme';

const logger = createLogger('UsersService');

function requireCurrentUserId(): string {
  if (!isAuthenticated()) {
    throw ErrorHandler.createError('auth', 'User not authenticated', false);
  }
  const userId = getCurrentUserId();
  if (!userId) {
    throw ErrorHandler.createError('auth', 'User not authenticated', false);
  }
  return userId;
}

function verifyOwnership(targetUserId: string): void {
  const currentUserId = requireCurrentUserId();
  if (targetUserId !== currentUserId) {
    throw ErrorHandler.createError(
      'permission',
      "You don't have permission to modify this account",
      false
    );
  }
}

function requireAnalyticsOptOut(record: { analytics_opt_out?: unknown }): boolean {
  if (typeof record.analytics_opt_out !== 'boolean') {
    throw new Error('The account analytics preference is unavailable');
  }

  return record.analytics_opt_out;
}

/** Transform PocketBase record to domain DTO */
function toUserDTO(record: UsersResponse): UserDTO {
  // PB schema marks avatar/timezone/beta_tester/verified/emailVisibility as
  // optional; Required<> on the response type hides this. Default here so the
  // UserDTO contract (always-present scalars) holds at runtime.
  return {
    id: record.id,
    email: record.email,
    username: record.username,
    avatar: record.avatar ?? '',
    timezone: record.timezone ?? '',
    themePreference: resolveThemePreference(record.theme_preference),
    palette:
      typeof record.web_theme_palette === 'string'
        ? resolvePalette(record.web_theme_palette)
        : undefined,
    lastSeenAnnouncement: record.last_seen_announcement,
    betaTester: record.beta_tester ?? false,
    verified: record.verified ?? false,
    emailVisibility: record.emailVisibility ?? false,
    createdAt: record.created,
    updatedAt: record.updated,
  };
}

export class UsersService {
  static async refreshDetachedSession(token: string, record: RecordModel) {
    const client = new PocketBase(pb.baseURL, new BaseAuthStore());
    client.authStore.save(token, record);
    return client.collection(Collections.Users).authRefresh();
  }

  static async verifySession(userId: string): Promise<boolean> {
    verifyOwnership(userId);
    const record = await pb.collection(Collections.Users).getOne(userId, {
      fields: 'id',
      requestKey: 'beta-session-check',
    });
    return record.id === userId;
  }

  /** Get a user profile by ID */
  static async getProfile(userId: string): Promise<UserDTO> {
    return ErrorHandler.handleAsync(async () => {
      const record = await pb.collection(Collections.Users).getOne(userId);
      return toUserDTO(record);
    }, 'Users.getProfile');
  }

  /** Update user fields (timezone, beta_tester, username, etc.). Verifies ownership. */
  static async update(
    userId: string,
    data: Partial<{
      username: string;
      timezone: string;
      theme_preference: AppTheme;
      web_theme_palette: Palette;
      beta_tester: boolean;
      analytics_opt_out: boolean;
    }>
  ): Promise<UserDTO> {
    verifyOwnership(userId);
    return ErrorHandler.handleAsync(async () => {
      const record = await pb.collection(Collections.Users).update(userId, data);
      return toUserDTO(record);
    }, 'Users.update');
  }

  /** Read the current account's analytics opt-out value. Verifies ownership. */
  static async getAnalyticsOptOut(userId: string): Promise<boolean> {
    verifyOwnership(userId);
    return ErrorHandler.handleAsync(async () => {
      const record = await pb.collection(Collections.Users).getOne(userId, {
        fields: 'analytics_opt_out',
      });
      return requireAnalyticsOptOut(record);
    }, 'Users.getAnalyticsOptOut');
  }

  /** Update the current account's analytics opt-out value. Verifies ownership. */
  static async updateAnalyticsOptOut(userId: string, optOut: boolean): Promise<boolean> {
    verifyOwnership(userId);
    return ErrorHandler.handleAsync(async () => {
      const record = await pb.collection(Collections.Users).update(userId, {
        analytics_opt_out: optOut,
      });
      return requireAnalyticsOptOut(record);
    }, 'Users.updateAnalyticsOptOut');
  }

  /** Listen for realtime connects and reconnects without replacing other listeners. */
  static async subscribeRealtimeConnect(callback: () => void): Promise<UnsubscribeFunc> {
    return ErrorHandler.handleAsync(
      () => pb.realtime.subscribe('PB_CONNECT', callback),
      'Users.subscribeRealtimeConnect'
    );
  }

  /** Subscribe to analytics preference changes for the current account. */
  static async subscribeAnalyticsPreference(
    userId: string,
    callback: (optOut: boolean) => void
  ): Promise<UnsubscribeFunc> {
    verifyOwnership(userId);
    return ErrorHandler.handleAsync(
      () =>
        pb.collection(Collections.Users).subscribe(
          userId,
          event => {
            if (event.action === 'delete') {
              callback(true);
              return;
            }

            const value = event.record.analytics_opt_out;
            callback(typeof value === 'boolean' ? value : true);
          },
          { fields: 'analytics_opt_out' }
        ),
      'Users.subscribeAnalyticsPreference'
    );
  }

  static async markAnnouncementSeen(userId: string, release: string): Promise<void> {
    verifyOwnership(userId);
    await pb
      .collection(Collections.Users)
      .update(userId, { last_seen_announcement: release }, { requestKey: null });
  }

  /** Mark the coloring walkthrough as seen. Verifies ownership. */
  static async markColoringWalkthroughSeen(userId: string): Promise<void> {
    verifyOwnership(userId);
    return ErrorHandler.handleAsync(async () => {
      await pb.collection(Collections.Users).update(userId, {
        coloring_walkthrough_seen: true,
        last_seen_announcement: WHATS_NEW_RELEASE,
      });

      try {
        await pb.collection(Collections.Users).authRefresh();
      } catch (error) {
        logger.warn('authRefresh after marking walkthrough seen failed', error);
      }
    }, 'Users.markColoringWalkthroughSeen');
  }

  /** Upload a new avatar (returns updated user record). Verifies ownership. */
  static async uploadAvatar(userId: string, avatarFile: File): Promise<UserDTO> {
    verifyOwnership(userId);
    return ErrorHandler.handleAsync(async () => {
      const formData = new FormData();
      formData.append('avatar', avatarFile);
      const record = await pb.collection(Collections.Users).update(userId, formData);
      return toUserDTO(record);
    }, 'Users.uploadAvatar');
  }

  /** Remove avatar (returns updated user record). Verifies ownership. */
  static async removeAvatar(userId: string): Promise<UserDTO> {
    verifyOwnership(userId);
    return ErrorHandler.handleAsync(async () => {
      const record = await pb.collection(Collections.Users).update(userId, { avatar: null });
      return toUserDTO(record);
    }, 'Users.removeAvatar');
  }

  /** Check if a username is available (excludes the given user ID) */
  static async isUsernameAvailable(username: string, excludeUserId: string): Promise<boolean> {
    return ErrorHandler.handleAsync(async () => {
      const fb = new FilterBuilder();
      fb.equals('username', username);
      fb.notEquals('id', excludeUserId);
      const result = await pb.collection(Collections.Users).getList(1, 1, {
        filter: fb.build(),
      });
      return result.items.length === 0;
    }, 'Users.isUsernameAvailable');
  }
}
