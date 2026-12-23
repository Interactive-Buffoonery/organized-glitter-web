import { useEffect, useEffectEvent, useState } from 'react';
import { focusManager, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { getFileUrl } from '@/lib/pocketbase';
import {
  NotesFeedService,
  type NotesFeedItemDTO,
  type NotesFeedTargetKey,
  type NotesFeedMergedContinuation,
  type NotesFeedPageResultDTO,
} from '@/services/pocketbase/notesFeed.service';
import { queryKeys, type NotesFeedQueryParams } from './queryKeys';
import type { MarkdownString } from '@/types/markdown';

export type NotesFeedFilters = NotesFeedQueryParams;
type NotesFeedItemKind = 'diamond' | 'coloring';

export interface NotesFeedItem {
  id: string;
  kind: NotesFeedItemKind;
  membershipKey?: NotesFeedTargetKey;
  content: MarkdownString;
  date: string;
  createdAt: string;
  imageUrl?: string;
  source: {
    id: string;
    title: string;
    subtitle?: string;
    pageNumber?: number;
    pageId?: string;
    status?: string;
    coverUrl?: string;
    detailUrl: string;
  };
  craftBadgeLabel: 'Diamond Painting' | 'Coloring Book';
}

export interface NotesFeedPageResult {
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
  totalsAreSnapshot: boolean;
  items: NotesFeedItem[];
  nextContinuation?: NotesFeedMergedContinuation;
}

interface NotesFeedPageParam {
  page: number;
  continuation?: NotesFeedMergedContinuation;
}

interface UseNotesFeedOptions {
  enabled?: boolean;
  validateScope?: () => Promise<boolean>;
}

/** PocketBase's built-in 100x100 thumb keeps 28px feed covers tiny on both collections. */
export const NOTES_FEED_COVER_THUMB = '100x100';

const getCraftBadgeLabel = (craft: NotesFeedItemKind) =>
  craft === 'diamond' ? 'Diamond Painting' : 'Coloring Book';

export function toFeedItem(item: NotesFeedItemDTO, journal = false): NotesFeedItem {
  const targetId = item.craft === 'diamond' ? item.source.id : item.source.pageId;
  const membershipKey: NotesFeedTargetKey | undefined =
    journal && targetId ? `${item.craft}:${targetId}` : undefined;
  const imageUrl = item.imageFile
    ? getFileUrl(
        { id: item.imageFile.recordId, collectionName: item.imageFile.collectionName },
        item.imageFile.filename
      )
    : undefined;

  const coverUrl = item.source.coverFile
    ? getFileUrl(
        {
          id: item.source.coverFile.recordId,
          collectionName: item.source.coverFile.collectionName,
        },
        item.source.coverFile.filename,
        NOTES_FEED_COVER_THUMB
      )
    : undefined;

  return {
    id: item.id,
    kind: item.craft,
    ...(membershipKey ? { membershipKey } : {}),
    content: item.content,
    date: item.date,
    createdAt: item.createdAt,
    imageUrl,
    source: {
      id: item.source.id,
      title: item.source.title,
      subtitle: item.source.subtitle,
      pageNumber: item.source.pageNumber,
      pageId: item.source.pageId,
      status: item.source.status,
      coverUrl,
      detailUrl:
        item.craft === 'diamond'
          ? `/projects/${item.source.id}`
          : `/coloring/${item.source.id}/pages/${item.source.pageId}`,
    },
    craftBadgeLabel: getCraftBadgeLabel(item.craft),
  };
}

async function fetchNotesFeedPage({
  userId,
  pageParam,
  filters,
  signal,
}: {
  userId: string;
  pageParam: NotesFeedPageParam;
  filters: NotesFeedFilters;
  signal: AbortSignal;
}): Promise<NotesFeedPageResult> {
  const result: NotesFeedPageResultDTO = await NotesFeedService.listForUser({
    userId,
    page: pageParam.page,
    ...filters,
    signal,
    ...(pageParam.continuation ? { continuation: pageParam.continuation } : {}),
  });

  return {
    page: result.page,
    perPage: result.perPage,
    totalItems: result.totalItems,
    totalPages: result.totalPages,
    totalsAreSnapshot: result.totalsAreSnapshot,
    items: result.items.map(item => toFeedItem(item, filters.collectionIds !== undefined)),
    nextContinuation: result.nextContinuation,
  };
}

const AUTO_ARCHIVE_LIMIT = 300;

export function useNotesFeed(filters: NotesFeedFilters = {}, options: UseNotesFeedOptions = {}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id;
  const { enabled = true, validateScope } = options;
  const scoped = Boolean(filters.collectionIds?.length);
  const isHistory = !!(filters.projectId || filters.sourceId);
  const isMergedFeed = !filters.craft || filters.craft === 'all';

  const queryKey = queryKeys.notesFeed.list(userId || 'anonymous', filters);
  const [requestedArchive, setRequestedArchive] = useState<string>();
  const feed = useInfiniteQuery<NotesFeedPageResult>({
    queryKey,
    meta: { notesSurface: isHistory ? 'history' : 'feed' },
    queryFn: ({ pageParam, signal }) =>
      fetchNotesFeedPage({
        userId: userId!,
        pageParam: pageParam as NotesFeedPageParam,
        filters,
        signal,
      }),
    enabled: !!userId && enabled,
    refetchOnWindowFocus: !scoped,
    initialPageParam: { page: 1 },
    getNextPageParam: lastPage => {
      if (isMergedFeed) {
        return lastPage.nextContinuation
          ? { page: lastPage.page + 1, continuation: lastPage.nextContinuation }
          : undefined;
      }
      return lastPage.page < lastPage.totalPages ? { page: lastPage.page + 1 } : undefined;
    },
  });

  const total = feed.data?.pages[0]?.totalItems;
  const scope = JSON.stringify(queryKey);
  const autoLoad = total !== undefined && total > 0 && total <= AUTO_ARCHIVE_LIMIT;
  const loadFullArchive = autoLoad || requestedArchive === scope;
  const archive = useQuery({
    queryKey: [...queryKey, 'archive'],
    meta: { notesSurface: isHistory ? 'history_archive' : 'archive' },
    queryFn: async ({ signal }) =>
      (await NotesFeedService.archive({ userId: userId!, ...filters, signal })).map(item =>
        toFeedItem(item, filters.collectionIds !== undefined)
      ),
    enabled: !!userId && enabled && feed.hasNextPage && loadFullArchive,
    refetchOnWindowFocus: !scoped,
  });

  const refreshFromStart = useEffectEvent(async (stillCurrent: () => boolean) => {
    if (validateScope && !(await validateScope())) return;
    if (stillCurrent()) await queryClient.resetQueries({ queryKey });
  });
  useEffect(() => {
    if (!scoped || !enabled || !userId) return;
    let current = true;
    const unsubscribe = focusManager.subscribe(focused => {
      if (focused) void refreshFromStart(() => current);
    });
    return () => {
      current = false;
      unsubscribe();
    };
  }, [scoped, enabled, userId, scope]);
  return {
    ...feed,
    fetchNextPage: async () => {
      const state = queryClient.getQueryState(queryKey);
      if (scoped && state && (state.isInvalidated || Date.now() - state.dataUpdatedAt > 15_000)) {
        if (!validateScope || (await validateScope())) await queryClient.resetQueries({ queryKey });
        return;
      }
      if (!validateScope || (await validateScope())) await feed.fetchNextPage();
    },
    archive: feed.hasNextPage && loadFullArchive ? archive : undefined,
    loadArchive:
      feed.hasNextPage && !loadFullArchive
        ? () => {
            if (!validateScope) setRequestedArchive(scope);
            else
              void validateScope().then(valid => {
                if (valid) setRequestedArchive(scope);
              });
          }
        : undefined,
  };
}
