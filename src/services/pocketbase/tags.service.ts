/**
 * @fileoverview Tag Service for PocketBase Integration
 *
 * Comprehensive service layer for managing tags and project-tag relationships.
 * Uses parameterized PocketBase filters for user-scoped queries.
 * Features user-scoped data access, tag creation, project association, and bulk operations.
 *
 * Security Features:
 * - All queries use secure parameterized filtering
 * - User-scoped data access ensures isolation
 * - Authentication validation for all operations
 * - Parameterized filters for user-provided values
 *
 * @author @serabi
 * @version 1.0.0
 * @since 2024-06-29
 */

import { ClientResponseError } from 'pocketbase';

import { pb } from '@/lib/pocketbase';
import { Tag, TagFormValues, TagFilterOptions } from '@/types/tag';
import { ServiceResponse, createSuccessResponse, createErrorResponse } from '@/types/shared';
import { TAG_COLOR_PALETTE } from '@/utils/ui/tagColors';
import { Collections, TagsResponse } from '@/types/pocketbase.types';
import { isAuthenticated, getCurrentUserId } from '@/services/auth';
import { createFilter } from '@/services/pocketbase/base/filterBuilder';
import { createLogger } from '@/utils/logger';
import { generateSlug } from '@/utils/ui/slugify';
import { captureSessionIdentity, isCurrentSessionIdentity } from '@/services/auth/sessionIdentity';
import { SessionChangedError } from '@/services/auth/sessionRecovery';

const logger = createLogger('TagService');

// PocketBase allows 20 creates per 5 seconds by default. Refused creates do not count, so
// a short wait resumes soon after the limit resets, and 12 tries outlast two resets.
const LINK_TRIES = 12;
const LINK_RETRY_MS = 1000;

/**
 * Auth wrapper: ensures user is authenticated before executing the operation.
 * Returns an error ServiceResponse if not authenticated.
 */
function withAuthentication<T>(
  operation: (userId: string) => Promise<ServiceResponse<T>>
): Promise<ServiceResponse<T>> {
  if (!isAuthenticated()) {
    return Promise.resolve(createErrorResponse(new Error('User not authenticated')));
  }
  const userId = getCurrentUserId();
  if (!userId) {
    return Promise.resolve(createErrorResponse(new Error('User not authenticated')));
  }
  return operation(userId);
}

/**
 * Extract hex colors from the centralized color palette for random tag assignment
 */
const TAG_COLORS = TAG_COLOR_PALETTE.map(color => color.hex);

/**
 * Transform PocketBase tag record to frontend Tag format
 *
 * Converts a PocketBase TagsResponse record to the standardized Tag interface
 * used throughout the frontend application. Normalizes field names and ensures
 * consistent data structure for UI components.
 *
 * @function
 * @param {TagsResponse} pbTag - Raw tag record from PocketBase
 * @returns {Tag} Normalized tag object for frontend use
 */
const transformPbTagToTag = (pbTag: TagsResponse): Tag => ({
  id: pbTag.id,
  userId: pbTag.user,
  name: pbTag.name,
  slug: pbTag.slug,
  color: pbTag.color,
  createdAt: pbTag.created,
  updatedAt: pbTag.updated,
});

/**
 * TagService - Comprehensive tag management for PocketBase
 *
 * Provides secure, user-scoped tag operations including CRUD operations,
 * project associations, and bulk statistics. All methods use authenticated
 * requests and secure parameter injection to prevent security vulnerabilities.
 *
 * @class TagService
 */
export class TagService {
  /**
   * Get all user's tags with optional filtering
   */
  static async getUserTags(
    options: TagFilterOptions = {},
    explicitUserId?: string
  ): Promise<ServiceResponse<Tag[]>> {
    if (explicitUserId) {
      return this._getUserTagsForUser(explicitUserId, options);
    }
    return withAuthentication(async (userId: string) => this._getUserTagsForUser(userId, options));
  }

  private static async _getUserTagsForUser(
    userId: string,
    options: TagFilterOptions = {}
  ): Promise<ServiceResponse<Tag[]>> {
    try {
      const filterBuilder = createFilter().userScope(userId);
      if (options.search) {
        filterBuilder.like('name', options.search);
      }
      const filter = filterBuilder.build();

      const tags: Tag[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const records = await pb.collection(Collections.Tags).getList(page, 200, {
          filter,
          sort: 'name,id',
        });
        tags.push(...records.items.map(transformPbTagToTag));
        totalPages = records.totalPages;
        page += 1;
      } while (page <= totalPages);

      return createSuccessResponse(tags);
    } catch (error) {
      return createErrorResponse(error as Error);
    }
  }

  /**
   * Create new tag. PocketBase rejects names that match an existing tag, ignoring case.
   */
  static async createTag(tagData: TagFormValues): Promise<ServiceResponse<Tag>> {
    return withAuthentication(async (userId: string) => {
      try {
        const trimmedName = tagData.name.trim();

        // Generate slug client-side using shared utility
        const slug = generateSlug(trimmedName);

        // Assign random color if not provided
        const color = tagData.color || TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)];

        const newTag = await pb.collection(Collections.Tags).create({
          user: userId,
          name: trimmedName,
          slug: slug,
          color,
        });

        if (!newTag) {
          logger.error('No tag data returned after creation');
          return createErrorResponse(new Error('Failed to retrieve tag data after creation'));
        }

        const tag = transformPbTagToTag(newTag);
        return createSuccessResponse(tag);
      } catch (error) {
        logger.error('Unexpected error during tag creation:', error);

        return createErrorResponse(error as Error);
      }
    });
  }

  /**
   * Update tag with secure validation. PocketBase rejects duplicate names.
   */
  static async updateTag(
    tagId: string,
    updates: Partial<TagFormValues>
  ): Promise<ServiceResponse<Tag>> {
    return withAuthentication(async (userId: string) => {
      try {
        // Verify the tag belongs to the current user
        try {
          const existingTag = await pb.collection(Collections.Tags).getOne(tagId, {
            fields: 'id,user',
          });

          if (existingTag.user !== userId) {
            return createErrorResponse(new Error('Unauthorized access to tag'));
          }
        } catch (_error) {
          return createErrorResponse(new Error('Tag not found or access denied'));
        }

        const updateData: Partial<{ name: string; slug: string; color: string }> = {};

        if (updates.name !== undefined) {
          const trimmedName = updates.name.trim();

          updateData.name = trimmedName;
          updateData.slug = generateSlug(trimmedName);
        }

        if (updates.color !== undefined) {
          updateData.color = updates.color;
        }

        const updatedTag = await pb.collection(Collections.Tags).update(tagId, updateData);

        const tag = transformPbTagToTag(updatedTag);
        return createSuccessResponse(tag);
      } catch (error) {
        logger.error('Error updating tag:', error);

        return createErrorResponse(error as Error);
      }
    });
  }

  /** Delete an unreferenced tag. PocketBase rejects tags that are still in use. */
  static async deleteTag(tagId: string): Promise<ServiceResponse<void>> {
    return withAuthentication(async (userId: string) => {
      try {
        // Verify the tag belongs to the current user
        try {
          const existingTag = await pb.collection(Collections.Tags).getOne(tagId, {
            fields: 'id,user',
          });

          if (existingTag.user !== userId) {
            return createErrorResponse(new Error('Unauthorized access to tag'));
          }
        } catch (_error) {
          return createErrorResponse(new Error('Tag not found or access denied'));
        }

        await pb.collection(Collections.Tags).delete(tagId);

        return createSuccessResponse(undefined);
      } catch (error) {
        logger.error('Error deleting tag:', error);
        return createErrorResponse(error as Error);
      }
    });
  }

  /**
   * Add tag to project. PocketBase checks ownership; an existing link counts as success.
   */
  static async addTagToProject(
    projectId: string,
    tagId: string,
    isSessionCurrent?: () => boolean
  ): Promise<ServiceResponse<void>> {
    const identity = captureSessionIdentity();
    const ensureSessionCurrent = () => {
      const isCurrent = isSessionCurrent?.() ?? isCurrentSessionIdentity(identity);
      if (!isCurrent) throw new SessionChangedError();
    };
    return withAuthentication(async () => {
      try {
        ensureSessionCurrent();
        // The create rule checks that both records belong to the user, and a unique index
        // on (project, tag) rejects repeats.
        for (let attempt = 1; ; attempt++) {
          try {
            await pb.collection(Collections.ProjectTags).create({ project: projectId, tag: tagId });
            break;
          } catch (error) {
            if (!(error instanceof ClientResponseError)) throw error;
            if (error.response.data?.tag?.code === 'validation_not_unique') break;
            if (error.status !== 429 || attempt === LINK_TRIES) throw error;
          }
          await new Promise(resolve => setTimeout(resolve, LINK_RETRY_MS));
          ensureSessionCurrent();
        }

        ensureSessionCurrent();
        return createSuccessResponse(undefined);
      } catch (error) {
        logger.error('Error adding tag to project:', error);
        return createErrorResponse(error as Error);
      }
    });
  }

  /**
   * Remove tag from project with security validation
   */
  static async removeTagFromProject(
    projectId: string,
    tagId: string
  ): Promise<ServiceResponse<void>> {
    return withAuthentication(async (userId: string) => {
      try {
        // Verify both project and tag belong to the current user
        const [project, tag] = await Promise.all([
          pb.collection(Collections.Projects).getOne(projectId, { fields: 'id,user' }),
          pb.collection(Collections.Tags).getOne(tagId, { fields: 'id,user' }),
        ]);

        if (project.user !== userId || tag.user !== userId) {
          return createErrorResponse(new Error('Unauthorized access'));
        }

        // Find and delete the project_tag relationship
        const projectTags = await pb.collection(Collections.ProjectTags).getList(1, 1, {
          filter: pb.filter('project = {:projectId} && tag = {:tagId}', { projectId, tagId }),
        });

        if (projectTags.items.length > 0) {
          await pb.collection(Collections.ProjectTags).delete(projectTags.items[0].id);
        }

        return createSuccessResponse(undefined);
      } catch (error) {
        logger.error('Error removing tag from project:', error);
        return createErrorResponse(error as Error);
      }
    });
  }

  /**
   * Get bulk tag statistics using reverse expansion for performance
   */
  static async getBulkTagStats(tagIds: string[]): Promise<ServiceResponse<Record<string, number>>> {
    return withAuthentication(async () => {
      try {
        const counts = Object.fromEntries(tagIds.map(tagId => [tagId, 0]));
        if (tagIds.length === 0) return createSuccessResponse(counts);

        const result = await pb.send<{ counts: Record<string, number> }>(
          '/api/stats/tag-project-counts',
          { method: 'GET' }
        );
        for (const tagId of tagIds) {
          counts[tagId] = result.counts[tagId] ?? 0;
        }
        return createSuccessResponse(counts);
      } catch (error) {
        logger.error('Error loading tag stats:', { error });
        return createErrorResponse(error as Error);
      }
    });
  }
}
