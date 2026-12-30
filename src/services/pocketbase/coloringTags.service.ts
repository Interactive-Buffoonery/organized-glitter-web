import { pb } from '@/lib/pocketbase';
import { withAuthentication } from './base/withAuthentication';
import {
  Collections,
  type ColoringBookTagsResponse,
  type ColoringTagsResponse,
} from '@/types/pocketbase.types';
import type { Tag, TagFormValues } from '@/types/tag';
import { createErrorResponse, createSuccessResponse, type ServiceResponse } from '@/types/shared';
import { TAG_COLOR_PALETTE } from '@/utils/ui/tagColors';
import { generateSlug } from '@/utils/ui/slugify';
import { createLogger } from '@/utils/logger';
import { isSessionChangedError } from '@/services/auth/sessionRecovery';
import { listAllPages } from '@/services/pocketbase/base/listAllPages';

type TagUsage = {
  books: number;
  pages: number;
};
const logger = createLogger('ColoringTagService');
const COLORING_TAGS_COLLECTION = 'coloring_tags';
const TAG_COLORS = TAG_COLOR_PALETTE.map(color => color.hex);

export type ExpandedBookTag = ColoringBookTagsResponse<{
  tag: Partial<ColoringTagsResponse>;
}>;

export const toTag = (record: Partial<ColoringTagsResponse>): Tag | null => {
  if (!record.id || !record.name) return null;
  return {
    id: record.id,
    userId: record.user ?? '',
    name: record.name,
    slug: record.slug ?? '',
    color: record.color ?? '#14b8a6',
    createdAt: record.created ?? '',
    updatedAt: record.updated ?? '',
  };
};

export class ColoringTagService {
  static async listColoringTags(
    options: { search?: string } = {}
  ): Promise<ServiceResponse<Tag[]>> {
    return withAuthentication(async userId => {
      try {
        const clauses = [pb.filter('user = {:userId}', { userId })];
        if (options.search?.trim()) {
          clauses.push(pb.filter('name ~ {:search}', { search: options.search.trim() }));
        }

        const records = await listAllPages(
          (page, pageSize) =>
            pb.collection(COLORING_TAGS_COLLECTION).getList<ColoringTagsResponse>(page, pageSize, {
              filter: clauses.join(' && '),
              sort: 'name',
            }),
          200,
          { recordLabel: 'coloring tags' }
        );

        return createSuccessResponse(
          records.items.map(record => toTag(record)).filter((tag): tag is Tag => Boolean(tag))
        );
      } catch (error) {
        logger.error('Error loading coloring tags:', { error });
        return createErrorResponse(error as Error);
      }
    });
  }

  static async createColoringTag(tagData: TagFormValues): Promise<ServiceResponse<Tag>> {
    return withAuthentication(async userId => {
      try {
        const trimmedName = tagData.name.trim();
        const tag = await pb.collection(COLORING_TAGS_COLLECTION).create<ColoringTagsResponse>({
          user: userId,
          name: trimmedName,
          slug: generateSlug(trimmedName),
          color: tagData.color || TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)],
        });
        const normalizedTag = toTag(tag);
        if (!normalizedTag) {
          return createErrorResponse(
            new Error('Failed to retrieve coloring tag data after creation')
          );
        }
        return createSuccessResponse(normalizedTag);
      } catch (error) {
        logger.error('Error creating coloring tag:', { error });
        return createErrorResponse(error as Error);
      }
    });
  }

  static async updateColoringTag(
    tagId: string,
    updates: Partial<TagFormValues>
  ): Promise<ServiceResponse<Tag>> {
    return withAuthentication(async userId => {
      try {
        const existingTag = await pb.collection(COLORING_TAGS_COLLECTION).getOne(tagId, {
          fields: 'id,user',
        });
        if (existingTag.user !== userId) {
          return createErrorResponse(new Error('Unauthorized access to coloring tag'));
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

        const updated = await pb
          .collection(COLORING_TAGS_COLLECTION)
          .update<ColoringTagsResponse>(tagId, updateData);
        const normalizedTag = toTag(updated);
        if (!normalizedTag) {
          return createErrorResponse(
            new Error('Failed to retrieve coloring tag data after update')
          );
        }
        return createSuccessResponse(normalizedTag);
      } catch (error) {
        logger.error('Error updating coloring tag:', { error });
        return createErrorResponse(error as Error);
      }
    });
  }

  static async deleteColoringTag(tagId: string): Promise<ServiceResponse<void>> {
    return withAuthentication(async userId => {
      try {
        const existingTag = await pb.collection(COLORING_TAGS_COLLECTION).getOne(tagId, {
          fields: 'id,user',
        });
        if (existingTag.user !== userId) {
          return createErrorResponse(new Error('Unauthorized access to coloring tag'));
        }

        await pb.collection(COLORING_TAGS_COLLECTION).delete(tagId);

        return createSuccessResponse(undefined);
      } catch (error) {
        logger.error('Error deleting coloring tag:', { error });
        return createErrorResponse(error as Error);
      }
    });
  }
  // With shownTagIds, only the difference between the two lists is saved, so
  // tag changes made on another device are left alone.
  static async syncBookTags(
    bookId: string,
    tagIds: string[],
    shownTagIds?: string[]
  ): Promise<ServiceResponse<void>> {
    return withAuthentication(async userId => {
      try {
        const book = await pb.collection(Collections.ColoringBooks).getOne(bookId, {
          fields: 'id,user',
        });
        if (book.user !== userId) {
          return createErrorResponse(new Error('Unauthorized access'));
        }

        const next = new Set(tagIds.filter(Boolean));
        const shown = new Set(shownTagIds);
        const uniqueTagIds = Array.from(next).filter(tagId => !shown.has(tagId));
        const tags = await Promise.all(
          uniqueTagIds.map(tagId =>
            pb.collection(COLORING_TAGS_COLLECTION).getOne(tagId, { fields: 'id,user' })
          )
        );

        if (tags.some(tag => tag.user !== userId)) {
          return createErrorResponse(new Error('Unauthorized access'));
        }

        const existing = await pb
          .collection(Collections.ColoringBookTags)
          .getFullList<ColoringBookTagsResponse>({
            filter: pb.filter('book = {:bookId}', { bookId }),
          });
        const existingByTag = new Map(existing.map(record => [record.tag, record.id]));

        await Promise.all(
          uniqueTagIds
            .filter(tagId => !existingByTag.has(tagId))
            .map(tagId =>
              pb.collection(Collections.ColoringBookTags).create({ book: bookId, tag: tagId })
            )
        );
        await Promise.all(
          existing
            .filter(record => !next.has(record.tag) && (!shownTagIds || shown.has(record.tag)))
            .map(record => pb.collection(Collections.ColoringBookTags).delete(record.id))
        );

        return createSuccessResponse(undefined);
      } catch (error) {
        if (isSessionChangedError(error)) throw error;
        logger.error('Error syncing coloring book tags:', { error });
        return createErrorResponse(error as Error);
      }
    });
  }

  static async getBulkColoringTagStats(
    tagIds: string[]
  ): Promise<ServiceResponse<Record<string, TagUsage>>> {
    return withAuthentication(async userId => {
      try {
        const counts: Record<string, TagUsage> = Object.create(null);
        if (tagIds.length === 0) return createSuccessResponse(counts);

        const result = await pb.send<{ counts: Record<string, number> }>(
          '/api/stats/coloring-tag-book-counts',
          { method: 'GET' }
        );
        for (const tagId of tagIds) {
          counts[tagId] = { books: result.counts[tagId] ?? 0, pages: 0 };
        }
        const links = await pb.collection('coloring_page_tags').getFullList<{ tag: string }>({
          filter: pb.filter('page.book.user = {:user}', { user: userId }),
          fields: 'tag',
          requestKey: null,
        });
        for (const link of links) if (counts[link.tag]) counts[link.tag].pages++;
        return createSuccessResponse(counts);
      } catch (error) {
        logger.error('Error loading coloring tag stats:', { error });
        return createErrorResponse(error as Error);
      }
    });
  }

  static async taggedPages(userId: string, tag: string) {
    const links = await pb.collection('coloring_page_tags').getFullList<{
      page: string;
      expand?: {
        page?: { book: string; page_number: number; expand?: { book?: { title: string } } };
      };
    }>({
      filter: pb.filter('page.book.user = {:user} && tag = {:tag}', { user: userId, tag }),
      expand: 'page.book',
      fields: 'page,expand.page.book,expand.page.page_number,expand.page.expand.book.title',
      sort: 'page.book.title,page.page_number,id',
      requestKey: null,
    });

    return links.map(link => {
      const page = link.expand?.page;
      if (!page?.expand?.book) throw new Error('Could not load tagged pages.');
      return {
        id: link.page,
        book: page.book,
        title: page.expand.book.title,
        number: page.page_number,
      };
    });
  }
}
